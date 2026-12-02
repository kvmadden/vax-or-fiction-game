// Pure helpers behind solo's interactive formats (Swipe it, Sort it, Match it, Slide it). No DOM, so each format's
// gesture-to-token rule and its reveal geometry are unit tested on their own (tests/unit/solo-interactive-formats.test.ts).
import type { PublicOption, PublicQuestion } from '../../network/protocol';

/** Swipe: how far (px) a card must travel before release commits it. */
export const SWIPE_COMMIT_PX = 96;
/** Swipe: a quick flick commits from a shorter drag. px per ms. */
export const SWIPE_FLICK_SPEED = 0.6;

/** A released swipe's token: right is fact (true), left is fiction (false), and a short, slow drag snaps back. */
export function swipeDecision(dx: number, velocity = 0): 'true' | 'false' | null {
  const fast = Math.abs(velocity) >= SWIPE_FLICK_SPEED && Math.abs(dx) >= SWIPE_COMMIT_PX / 3;
  if (Math.abs(dx) < SWIPE_COMMIT_PX && !fast) return null;
  return dx > 0 ? 'true' : 'false';
}

/** Swipe: the card's tilt while dragging, capped so it never spins. */
export function swipeTilt(dx: number): number {
  return Math.max(-14, Math.min(14, dx / 16));
}

/** Sort: the token once every item has a bucket, or null while any item is still unsorted. */
export function sortChoice(placement: readonly (0 | 1 | null)[]): string | null {
  if (placement.length === 0 || placement.some((bucket) => bucket === null)) return null;
  return placement.map((bucket) => (bucket === 1 ? 'b' : 'a')).join('-');
}

/** Sort: each item's bucket in a token ("a-b-a-a"), or null for a token of the wrong shape. */
export function sortPlacement(token: string | null | undefined, count: number): (0 | 1)[] | null {
  const parts = String(token ?? '').split('-');
  if (parts.length !== count || parts.some((part) => part !== 'a' && part !== 'b')) return null;
  return parts.map((part) => (part === 'b' ? 1 : 0));
}

/** Match: pairs a left item with a right one. A right item already taken leaves its old partner, so pairs stay one to one. */
export function pairUp(pairs: readonly (number | null)[], left: number, right: number): (number | null)[] {
  return pairs.map((current, index) => (index === left ? right : current === right ? null : current));
}

/** Match: the token once every left item has a partner, or null while any is open. */
export function matchChoice(pairs: readonly (number | null)[]): string | null {
  if (pairs.length === 0 || pairs.some((right) => right === null)) return null;
  return pairs.map((right) => String.fromCharCode(97 + (right as number))).join('-');
}

/** Match: each left item's partner index in a token, or null for a token of the wrong shape. */
export function matchPairs(token: string | null | undefined, count: number): number[] | null {
  const parts = String(token ?? '').split('-');
  if (parts.length !== count) return null;
  const indexes = parts.map((part) => part.charCodeAt(0) - 97);
  return indexes.every((index) => Number.isInteger(index) && index >= 0 && index < count) ? indexes : null;
}

/**
 * Match: the order the right column shows its items in. Never the authored order (that would line every pair up),
 * and stable for one question so a re-render never reshuffles under a finger.
 */
export function matchDisplayOrder(count: number, seed: string): number[] {
  let hash = 2166136261;
  for (const char of seed) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
  const order = Array.from({ length: count }, (_, index) => index);
  for (let index = count - 1; index > 0; index -= 1) {
    hash = Math.imul(hash ^ (hash >>> 13), 1274126177) >>> 0;
    const swap = hash % (index + 1);
    [order[index], order[swap]] = [order[swap]!, order[index]!];
  }
  if (order.some((value, index) => value === index)) {
    // A derangement: rotate by one, so no right item sits across from its own partner.
    return Array.from({ length: count }, (_, index) => (index + 1) % count);
  }
  return order;
}

/** Slide: one snap point on the slider, the value it shows, and the answer range (choice token) it falls in. */
export interface SlideTick {
  value: number;
  token: string;
  /** 0 to 1 along the track. */
  position: number;
  /** A range edge, drawn as a taller tick. */
  edge: boolean;
}

export const SLIDE_TICKS_PER_RANGE = 4;

function roundFor(span: number, value: number): number {
  const step = span / SLIDE_TICKS_PER_RANGE;
  if (step >= 1) return Math.round(value);
  return Math.round(value * 10) / 10;
}

/**
 * Slide: the snap points. Every answer range gets the same width on the track whatever its numeric span, so ranges
 * that double (1-2, 2-4, 4-8) stay as easy to land on as even ones. Each range has four snaps, and a snap on a shared
 * edge belongs to the range it starts.
 */
export function slideTicks(options: readonly PublicOption[]): SlideTick[] {
  const ranges = options.filter((option) => Number.isFinite(option.min) && Number.isFinite(option.max));
  const ticks: SlideTick[] = [];
  const total = ranges.length * SLIDE_TICKS_PER_RANGE;
  ranges.forEach((range, rangeIndex) => {
    const span = (range.max as number) - (range.min as number);
    for (let step = 0; step < SLIDE_TICKS_PER_RANGE; step += 1) {
      ticks.push({
        value: roundFor(span, (range.min as number) + (span * step) / SLIDE_TICKS_PER_RANGE),
        token: range.token,
        position: total === 0 ? 0 : (rangeIndex * SLIDE_TICKS_PER_RANGE + step) / total,
        edge: step === 0,
      });
    }
  });
  const last = ranges.at(-1);
  if (last) ticks.push({ value: last.max as number, token: last.token, position: 1, edge: true });
  return ticks;
}

/** Slide: where an exact value sits on the track (0 to 1), on the same equal-width ranges the snaps use. */
export function slidePosition(options: readonly PublicOption[], value: number): number {
  const ranges = options.filter((option) => Number.isFinite(option.min) && Number.isFinite(option.max));
  if (ranges.length === 0 || !Number.isFinite(value)) return 0;
  const index = ranges.findIndex((range) => (range.min as number) <= value && value <= (range.max as number));
  if (index < 0) return value < (ranges[0]!.min as number) ? 0 : 1;
  const range = ranges[index]!;
  const span = (range.max as number) - (range.min as number);
  const within = span > 0 ? (value - (range.min as number)) / span : 0;
  return (index + within) / ranges.length;
}

/** Slide: the exact value the player landed on, kept for the reveal (the choice token only names the range). */
const slideMemory = new Map<string, number>();
export function rememberSlide(questionInstanceId: string | undefined, value: number): void {
  if (questionInstanceId) slideMemory.set(questionInstanceId, value);
}
export function recallSlide(questionInstanceId: string | undefined): number | null {
  return questionInstanceId ? slideMemory.get(questionInstanceId) ?? null : null;
}

/** Shown with its unit: "6 times", "80%". */
export function withUnit(value: number, unit?: string): string {
  return `${value}${unit === '%' ? '%' : unit ? ` ${unit}` : ''}`;
}

/** True when this question plays as one of the interactive formats, so the reveal shows its own moment. */
export function hasFormatReveal(question?: PublicQuestion | null): boolean {
  if (!question) return false;
  return question.format === 'swipe' || question.format === 'slide' || question.format === 'meter'
    || (question.kind === 'sort' && Boolean(question.sort)) || (question.kind === 'match' && Boolean(question.match))
    || (question.kind === 'spot' && Boolean(question.spot)) || (question.kind === 'due' && Boolean(question.due))
    || (question.kind === 'craft' && Boolean(question.craft));
}

/** Who's due: the token for the cards as tapped. "a" marks a card due today, "b" not due, so tapping none is an answer. */
export function dueChoice(due: readonly boolean[]): string {
  return due.map((value) => (value ? 'a' : 'b')).join('-');
}

/** Who's due: each card's due flag in a token, or null for a token of the wrong shape. */
export function duePlacement(token: string | null | undefined, count: number): boolean[] | null {
  const parts = String(token ?? '').split('-');
  if (parts.length !== count || parts.some((part) => part !== 'a' && part !== 'b')) return null;
  return parts.map((part) => part === 'a');
}

/** Who's due: the lock button names the call it will make. */
export function lockLabel(count: number, total: number): string {
  if (count === 0) return 'Lock in: none due';
  if (count === total) return 'Lock in: all due';
  return `Lock in: ${count} due`;
}

/** A single-letter token's index ("c" is 2), or null for anything else. */
export function letterIndex(token: string | null | undefined): number | null {
  if (typeof token !== 'string' || !/^[a-f]$/.test(token)) return null;
  return token.charCodeAt(0) - 97;
}

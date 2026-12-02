import { familyTiles, stemKey, type PatternFamilyId, type PatternTile } from "./families";
import { familyForStatement } from "./topic-map";

/**
 * Which picture sits behind each solo screen (Kevin, 2026-11-12: "a good variety ... ideally never back to back", and 2026-11-13: the
 * art must stay with the topic and keep one size).
 *
 * A background is a tile drawn at a placement. The rule for a solo round:
 * - The round draws its own topic's art only: the family most of its questions belong to. A question from another family inside the
 *   round still shows the round's art, so the topic never wanders and the motif keeps one size across the round. When a family has
 *   several tiles they rotate, and no question repeats the tile before it unless the family has only one.
 * - A question and its reveal are one picture: the reveal keeps its question's tile and placement, so the art holds still while the
 *   answer turns over and never re-fades.
 * - Variety comes from the placement (offset, turn and mirror, never the size). Each question takes a placement different from
 *   the question before, and each tile takes all six before it lands at any of them twice.
 * - The round's own questions seed the choices, so a round looks the same on every render and a replay, which always deals
 *   a new order, looks different.
 *
 * Outside a solo round (the big screen, a hosted room's phones, the setup sample) a question draws its family's tile at the
 * first placement, which is the layer exactly as it has always been, choosing among several tiles by the question's own stem.
 * This module loads with the pattern layer, never with the page.
 */

/** One way to lay a tile: its offset as a share of one tile, its turn in degrees, its size over the tile's own, and a mirror. */
export interface Placement {
  id: string;
  dx: number;
  dy: number;
  rotate: number;
  zoom: number;
  mirror: boolean;
}

/**
 * Six placements. The first is the layer as it has always been. Every zoom is 1: a placement moves and turns the motif but never
 * resizes it, so the art keeps one scale across a round (the tile's own scale, families.ts, is measured for contrast). Turns stay
 * within 9 degrees, which the tile's overhang (inset -24 percent in patterns.css) covers on every surface.
 */
export const PLACEMENTS: readonly Placement[] = [
  { id: "p0", dx: 0, dy: 0, rotate: -4, zoom: 1, mirror: false },
  { id: "p1", dx: 0.5, dy: 0.25, rotate: 5, zoom: 1, mirror: true },
  { id: "p2", dx: 0.33, dy: 0.6, rotate: -9, zoom: 1, mirror: false },
  { id: "p3", dx: 0.75, dy: 0.5, rotate: 2, zoom: 1, mirror: true },
  { id: "p4", dx: 0.2, dy: 0.85, rotate: -6, zoom: 1, mirror: true },
  { id: "p5", dx: 0.6, dy: 0.1, rotate: 8, zoom: 1, mirror: false },
];

export interface Backdrop {
  family: PatternFamilyId;
  tile: PatternTile;
  placement: Placement;
  /** The tile and the placement together. Two screens with the same key are the same picture. */
  key: string;
}

export interface PlannedQuestion {
  stem: string;
  ask: Backdrop;
  reveal: Backdrop;
}

export interface RoundPlan {
  /** In the round's order. A question with no family (none in the bundled decks) has null and draws nothing. */
  questions: readonly (PlannedQuestion | null)[];
  /** Every tile the round draws, in the order it first shows, for the prefetch. */
  tiles: readonly PatternTile[];
}

const backdrop = (family: PatternFamilyId, tile: PatternTile, placement: Placement): Backdrop => ({ family, tile, placement, key: `${tile.file}@${placement.id}` });

function hashText(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** A small seeded generator (mulberry32), so a round's choices are varied and the same on every render. */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A seeded tie-break rank for every name, so equal choices fall a different way each round. */
function ranks(names: readonly string[], random: () => number): Map<string, number> {
  return new Map(names.map((name) => [name, random()]));
}

/** The least used of `options` by `uses`, ties by `rank`. `options` is never empty here. */
function leastUsed<T extends object>(options: readonly T[], uses: (option: T) => number, rank: (option: T) => number): T {
  let best = options[0]!;
  for (const option of options.slice(1)) {
    const a = uses(option);
    const b = uses(best);
    if (a < b || (a === b && rank(option) < rank(best))) best = option;
  }
  return best;
}

/** The backdrop for a question outside a solo round: its family's tile at the first placement, as the layer has always drawn it. */
export function defaultBackdrop(statement: string | null | undefined): Backdrop | null {
  const family = familyForStatement(statement);
  if (!family || !statement) return null;
  const tiles = familyTiles(family);
  return backdrop(family, tiles[hashText(stemKey(statement)) % tiles.length]!, PLACEMENTS[0]!);
}

/** The backdrops for a solo round's questions, in the order they are asked. See the rule at the top of this file. */
export function planRound(statements: readonly (string | null | undefined)[]): RoundPlan {
  const stems = statements.map((statement) => (statement ? stemKey(statement) : ""));
  const random = seeded(hashText(stems.join("|")));
  const families = statements.map((statement) => familyForStatement(statement));
  // The round's own family: the one most of its questions belong to, the first to appear winning a tie.
  const counts = new Map<PatternFamilyId, number>();
  for (const family of families) if (family) counts.set(family, (counts.get(family) ?? 0) + 1);
  let roundFamily: PatternFamilyId | null = null;
  for (const [family, count] of counts) if (roundFamily === null || count > counts.get(roundFamily)!) roundFamily = family;
  if (roundFamily === null) return { questions: statements.map(() => null), tiles: [] };
  const own = familyTiles(roundFamily);
  const tileRank = ranks(own.map((tile) => tile.file), random);
  const placementRank = ranks(PLACEMENTS.map((placement) => placement.id), random);

  const tileUses = new Map<string, number>();
  const placementUses = new Map<string, number>();
  const pairUses = new Map<string, number>();
  const order: PatternTile[] = [];
  let lastTile: string | null = null;
  let lastPlacement: string | null = null;

  const place = (tile: PatternTile): Placement => {
    // Never the placement of the question before. Then the placement this tile has had least, so a motif moves to new spots
    // and takes all six before it lands anywhere twice. Then the placement used least in the round, so the screens spread evenly.
    const open = PLACEMENTS.filter((placement) => placement.id !== lastPlacement);
    const chosen = leastUsed(
      open,
      (placement) => (pairUses.get(`${tile.file}@${placement.id}`) ?? 0) * 100 + (placementUses.get(placement.id) ?? 0),
      (placement) => placementRank.get(placement.id)!,
    );
    placementUses.set(chosen.id, (placementUses.get(chosen.id) ?? 0) + 1);
    pairUses.set(`${tile.file}@${chosen.id}`, (pairUses.get(`${tile.file}@${chosen.id}`) ?? 0) + 1);
    lastPlacement = chosen.id;
    return chosen;
  };

  const questions = statements.map((_, index): PlannedQuestion | null => {
    if (!families[index]) return null;
    // A family with one tile keeps it and only the placement changes. With several, the one just shown is skipped.
    const options = own.length > 1 ? own.filter((tile) => tile.file !== lastTile) : own;
    const tile = leastUsed(options, (option) => tileUses.get(option.file) ?? 0, (option) => tileRank.get(option.file)!);
    if (!tileUses.has(tile.file)) order.push(tile);
    tileUses.set(tile.file, (tileUses.get(tile.file) ?? 0) + 1);
    lastTile = tile.file;
    const ask = backdrop(roundFamily!, tile, place(tile));
    // The reveal is its question's own picture, so the art holds still while the answer turns over.
    return { stem: stems[index]!, ask, reveal: ask };
  });
  return { questions, tiles: order };
}

/** The planned backdrop for a statement in a round, on the question or on its reveal, or null when the round does not hold it. */
export function plannedBackdrop(plan: RoundPlan, statement: string | null | undefined, revealing: boolean): Backdrop | null {
  if (!statement) return null;
  const stem = stemKey(statement);
  const entry = plan.questions.find((question) => question?.stem === stem);
  if (!entry) return null;
  return revealing ? entry.reveal : entry.ask;
}

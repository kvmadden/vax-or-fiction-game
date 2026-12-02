import type { Citation, Deck, Question, SlideEntry } from '../data/types';
import { answerDetail, estimateTruthLabel, isQuestionSlide, questionKind } from '../engine/kinds';
import { recapHeadline } from '../engine/closing-recap';
import { COUNTER_REPLIES, QUESTION_REPLY_MAP, type CounterReply } from './counter-replies.generated';
import { rankMostMissed, type QuestionResult } from './room-results';

/**
 * The facilitator debrief's view model. Every word on a card comes from authored, sourced content: the claim and the
 * answer from the question itself, the source from its citation, and the practice reply from Counter intelligence's
 * own script (counter-replies.generated.ts). Nothing here writes a clinical sentence.
 */

export interface DebriefSegment {
  label: string;
  count: number;
  /** True for the part of the bar that was right. */
  right: boolean;
}

export interface DebriefSource {
  label: string;
  url: string | null;
  accessed: string | null;
}

export interface DebriefItem {
  rank: number;
  questionId: string;
  claim: string;
  claimEmphasis?: string[];
  kind: string;
  answered: number;
  right: number;
  pctRight: number;
  split: DebriefSegment[];
  /** The answer chip: "Answer · False", "Answer · Myth", "Answer · 71%" or "Answer". */
  answerChip: string;
  /** The tone of the chip: the show's own vax teal for true, fiction orange for false, gold otherwise. */
  answerTone: 'true' | 'false' | 'neutral';
  /** The authored line that says why. */
  answerText: string;
  sources: DebriefSource[];
  reply: CounterReply | null;
}

export interface DebriefGlance {
  questionId: string;
  pctRight: number;
  /** 1 to 3 when this claim is one of the debriefed misses. */
  rank: number | null;
}

export interface DebriefModel {
  sample: boolean;
  /** Every answered claim in run order, for the room-at-a-glance chart. */
  glance: DebriefGlance[];
  questionsPlayed: number;
  answers: number;
  pctRightOverall: number | null;
  items: DebriefItem[];
}

const pct = (right: number, answered: number): number => (answered > 0 ? Math.round((right / answered) * 100) : 0);

export function citationsFor(question: Question, deck: Pick<Deck, 'citations'> | null | undefined): Citation[] {
  if (Array.isArray(question.citations) && question.citations.length > 0) return question.citations;
  if (question.source && typeof question.source === 'object') return [question.source];
  const byId = new Map((deck?.citations ?? []).map((citation) => [citation.id, citation]));
  return (question.sourceIds ?? []).map((id) => byId.get(id)).filter((citation): citation is Citation => Boolean(citation));
}

function sourceOf(citation: Citation): DebriefSource {
  return {
    label: String(citation.shortDisplayLine || citation.publisher || citation.id).trim(),
    url: typeof citation.url === 'string' && /^https:\/\//.test(citation.url) ? citation.url : null,
    accessed: citation.accessedDate ?? citation.lastVerified ?? null,
  };
}

function splitFor(question: Question, result: QuestionResult): DebriefSegment[] {
  if (questionKind(question) === 'binary') {
    const truth = question.answer !== false;
    return [
      { label: 'True', count: result.choices.true ?? 0, right: truth },
      { label: 'False', count: result.choices.false ?? 0, right: !truth },
    ];
  }
  return [
    { label: 'Right', count: result.right, right: true },
    { label: 'Missed', count: result.answered - result.right, right: false },
  ];
}

function answerFor(question: Question): Pick<DebriefItem, 'answerChip' | 'answerTone' | 'answerText'> {
  const kind = questionKind(question);
  const reveal = String(question.reveal ?? '').trim();
  // One chip shape everywhere: "Answer", then the value when the answer has a short one.
  if (kind === 'binary') {
    const truth = question.answer !== false;
    return { answerChip: `Answer · ${truth ? 'True' : 'False'}`, answerTone: truth ? 'true' : 'false', answerText: reveal };
  }
  // The claim shown for a myth-among-three is the myth line itself, so its answer is that it is the myth.
  if (kind === 'myth-among-three') return { answerChip: 'Answer · Myth', answerTone: 'false', answerText: reveal };
  if (kind === 'estimate') return { answerChip: `Answer · ${estimateTruthLabel(question)}`, answerTone: 'neutral', answerText: reveal };
  return { answerChip: 'Answer', answerTone: 'neutral', answerText: answerDetail(question) || reveal };
}

/** One spelling for a source page, so the same CDC page matches whichever way it was written down. */
export function normalizeSourceUrl(url: unknown): string {
  if (typeof url !== 'string') return '';
  try {
    const parsed = new URL(url.trim());
    const path = parsed.pathname.replace(/\/index\.html?$/i, '').replace(/\/+$/, '');
    return `${parsed.hostname.replace(/^www\./i, '').toLowerCase()}${path.toLowerCase()}`;
  } catch {
    return '';
  }
}

const sameText = (a: unknown, b: unknown) => typeof a === 'string' && typeof b === 'string'
  && a.normalize('NFKC').replace(/\s+/g, ' ').trim() === b.normalize('NFKC').replace(/\s+/g, ' ').trim();

/**
 * The approved reply for a room question, or null. Question ids are deck-local (flagship q3 and the show deck's q3 are
 * different claims), so a reply attaches only when the question in the room reads the same as the mapped question in
 * the deck. A wrong or stale deck id then shows no reply instead of a reply to another claim.
 */
export function replyFor(deckId: string, question: Question, deck: Pick<Deck, 'questions' | 'citations'> | null | undefined): CounterReply | null {
  const ref = QUESTION_REPLY_MAP[`${deckId}:${question.id}`];
  if (!ref) return null;
  const mapped = deck?.questions?.find((entry) => entry.id === question.id);
  if (!mapped || !sameText(recapHeadline(mapped), recapHeadline(question))) return null;
  const reply = COUNTER_REPLIES[ref];
  if (!reply) return null;
  // Same fact, checked by source: the line must cite a Counter claim from a page this question itself cites.
  const sources = new Set(citationsFor(question, deck as Pick<Deck, 'citations'>).map((citation) => normalizeSourceUrl(citation.url)).filter(Boolean));
  return reply.claims.some((claim) => sources.has(normalizeSourceUrl(claim.url))) ? reply : null;
}

export function buildDebrief({
  deckId,
  deck,
  run,
  results,
  sample = false,
  limit = 3,
}: {
  deckId: string;
  deck: Pick<Deck, 'citations' | 'questions'> | null | undefined;
  run: readonly SlideEntry[] | null | undefined;
  results: readonly QuestionResult[];
  sample?: boolean;
  limit?: number;
}): DebriefModel {
  const questions = new Map<string, Question>();
  for (const slide of run ?? []) if (isQuestionSlide(slide)) questions.set((slide as Question).id, slide as Question);
  const answers = results.reduce((sum, result) => sum + result.answered, 0);
  const right = results.reduce((sum, result) => sum + result.right, 0);
  const items: DebriefItem[] = rankMostMissed(results.filter((result) => questions.has(result.questionId)), limit).map((result, index) => {
    const question = questions.get(result.questionId)!;
    const emphasis = questionKind(question) !== 'myth-among-three' && question.emphasis?.length ? question.emphasis : undefined;
    return {
      rank: index + 1,
      questionId: result.questionId,
      claim: recapHeadline(question),
      ...(emphasis ? { claimEmphasis: emphasis } : {}),
      kind: result.kind,
      answered: result.answered,
      right: result.right,
      pctRight: pct(result.right, result.answered),
      split: splitFor(question, result),
      ...answerFor(question),
      sources: citationsFor(question, deck).map(sourceOf),
      reply: replyFor(deckId, question, deck),
    };
  });
  const rankOf = new Map(items.map((item) => [item.questionId, item.rank]));
  const glance = results
    .filter((result) => questions.has(result.questionId))
    .map((result) => ({ questionId: result.questionId, pctRight: pct(result.right, result.answered), rank: rankOf.get(result.questionId) ?? null }));
  return {
    sample,
    glance,
    questionsPlayed: results.length,
    answers,
    pctRightOverall: answers > 0 ? pct(right, answers) : null,
    items,
  };
}

/** "The 3 claims your team got most wrong", with the count the room actually earned. */
export function debriefHeadline(count: number): string {
  if (count <= 0) return 'Your team got every claim right';
  if (count === 1) return 'The claim your team got most wrong';
  return `The ${count} claims your team got most wrong`;
}

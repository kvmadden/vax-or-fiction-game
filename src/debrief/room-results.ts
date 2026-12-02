import type { Question, SlideEntry } from '../data/types';
import { isQuestionSlide, isRightChoice, questionKind, validChoice } from '../engine/kinds';

/**
 * Anonymous room results (frontline readiness, 2026-11-13). What a hosted room believed, per question, as counts only:
 * how many phones answered, how many picked each choice, and how many were right. Nothing about a person is read or
 * kept. The input is the host's own per-question tally (roomStats.questions[id].choices, written at settlement in
 * game-store.ts), never the per-device vote map, the seen-devices roster, a nickname or a team.
 *
 * The facilitator debrief reads these in memory for the live room. The same rows are what the dormant room report
 * sends (report-room-results.ts) once the migration in supabase/migrations is applied and the Privacy page change
 * that VOF-72 requires ships with it.
 */

/** The only fields a stored row or a report entry may carry. A test pins this list. */
export const RESULT_FIELDS = ['deckId', 'questionId', 'kind', 'answered', 'right', 'choices'] as const;

export interface QuestionResult {
  deckId: string;
  questionId: string;
  kind: string;
  /** Phones that locked a valid answer. */
  answered: number;
  /** Of those, how many were right under the question's own key. */
  right: number;
  /** Count per choice token ("true", "false", "a", "b-a-c"...). */
  choices: Record<string, number>;
}

/** The per-question tally shape the host store keeps. Only `choices` is read. */
export interface QuestionTallyLike {
  choices?: Record<string, unknown> | null;
}

const count = (value: unknown): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
};

/** One question's anonymous result, or null when nobody answered it. Invalid tokens are dropped, never counted. */
export function questionResult(deckId: string, question: Question, tally: QuestionTallyLike | null | undefined): QuestionResult | null {
  const choices: Record<string, number> = {};
  let answered = 0;
  let right = 0;
  for (const [token, raw] of Object.entries(tally?.choices ?? {})) {
    const n = count(raw);
    if (n === 0 || !validChoice(question, token)) continue;
    choices[token] = n;
    answered += n;
    if (isRightChoice(question, token)) right += n;
  }
  if (answered === 0) return null;
  return { deckId, questionId: question.id, kind: questionKind(question), answered, right, choices };
}

/** Every answered question of a run, in run order. */
export function buildRoomResults(
  deckId: string,
  run: readonly SlideEntry[] | null | undefined,
  tallies: Record<string, QuestionTallyLike | undefined> | null | undefined,
): QuestionResult[] {
  const results: QuestionResult[] = [];
  const seen = new Set<string>();
  for (const slide of run ?? []) {
    if (!isQuestionSlide(slide)) continue;
    const question = slide as Question;
    if (seen.has(question.id)) continue;
    seen.add(question.id);
    const result = questionResult(deckId, question, tallies?.[question.id]);
    if (result) results.push(result);
  }
  return results;
}

/** Share right, 0 to 1. */
export const shareRight = (result: Pick<QuestionResult, 'answered' | 'right'>): number => (result.answered > 0 ? result.right / result.answered : 1);

/**
 * The claims a team got most wrong: the lowest share right first, then the one more people answered (a 2 of 10 miss
 * says more than 0 of 1), then run order. A question everyone got right is not a miss and never appears.
 */
export function rankMostMissed(results: readonly QuestionResult[], limit = 3): QuestionResult[] {
  return results
    .map((result, order) => ({ result, order }))
    .filter(({ result }) => result.answered > 0 && result.right < result.answered)
    .sort((a, b) => shareRight(a.result) - shareRight(b.result) || b.result.answered - a.result.answered || a.order - b.order)
    .slice(0, Math.max(0, Math.floor(limit)))
    .map(({ result }) => result);
}

/** One report row, exactly RESULT_FIELDS plus the question's text version, rebuilt field by field. */
export interface ReportRow {
  deckId: string;
  questionId: string;
  textVersion: number;
  kind: string;
  answered: number;
  right: number;
  choices: Record<string, number>;
}

/**
 * The body the dormant room report posts to public.vof_report_room_results. The room id and host credential ride
 * only so the function can check this is the room's real host and accept one report per room. The function stores
 * neither: each stored row is a ReportRow under its own random id and the month.
 */
export function buildRoomReport(
  roomId: string,
  credential: string,
  results: readonly QuestionResult[],
  textVersionFor: (deckId: string, questionId: string) => number = () => 1,
): { version: 1; roomId: string; credential: string; questions: ReportRow[] } {
  return {
    version: 1,
    roomId,
    credential,
    questions: results.map((result) => ({
      deckId: result.deckId,
      questionId: result.questionId,
      textVersion: textVersionFor(result.deckId, result.questionId),
      kind: result.kind,
      answered: result.answered,
      right: result.right,
      choices: { ...result.choices },
    })),
  };
}

import type { Deck, Question, SlideEntry } from '../data/types';
import type { QuestionTallyLike } from './room-results';

/**
 * The sample room behind /debrief: SYNTHETIC votes, written by hand so a hiring manager or a new facilitator can see
 * the debrief without hosting a room. No real room, team or person produced these numbers, and the page says so in
 * its first line. The questions are the real Teams demo set, so every claim, answer, source and practice reply on the
 * page is the shipped content.
 */
export const SAMPLE_ROOM = Object.freeze({
  label: 'Sample room, not real data',
  deckId: 'vax-or-fiction',
  modeId: 'demo',
  phones: 14,
  tallies: Object.freeze({
    q4: { choices: { true: 9, false: 5 } },
    q19: { choices: { b: 4, c: 8, d: 2 } },
    q5: { choices: { true: 5, false: 9 } },
    q33: { choices: { b: 2, c: 7, d: 5 } },
    q21: { choices: { a: 3, b: 9, c: 1, d: 1 } },
    q22: { choices: { a: 2, b: 10, c: 1 } },
    q30: { choices: { a: 8, b: 5, c: 1 } },
    q16: { choices: { a: 10, b: 4 } },
    q25: { choices: { a: 6, b: 3, c: 5 } },
    q18: { choices: { true: 7, false: 7 } },
    q29: { choices: { a: 1, b: 3, c: 9, d: 1 } },
    q15: { choices: { 'a-b-c-d': 9, 'b-a-c-d': 4, 'a-b-d-c': 1 } },
  } satisfies Record<string, QuestionTallyLike>),
});

/** The sample room's run: the deck's Teams demo questions, in their order. */
export function sampleRun(deck: Deck): (Question & SlideEntry)[] {
  const ids = deck.modes[SAMPLE_ROOM.modeId]?.questionIds ?? [];
  return ids
    .map((id) => deck.questions.find((question) => question.id === id))
    .filter((question): question is Question => Boolean(question))
    .map((question, index) => ({ ...question, type: 'question', displayNumber: index + 1, displayCount: ids.length }));
}

// Edge cases for anonymous room aggregates. The wider room-results-aggregate suite covers storage privacy and payload shape.
import assert from 'node:assert/strict';
import test from 'node:test';

import { vaxOrFictionDeck } from '../../src/data/decks/vax-or-fiction';
import type { Question, SlideEntry } from '../../src/data/types';
import {
  buildRoomReport,
  buildRoomResults,
  questionResult,
  rankMostMissed,
  shareRight,
  type QuestionResult,
} from '../../src/debrief/room-results';

const questionSlide = (id: string): SlideEntry => {
  const question = vaxOrFictionDeck.questions.find((entry) => entry.id === id);
  assert.ok(question, `deck has ${id}`);
  return { ...question, type: 'question' } as Question & SlideEntry;
};

const result = (questionId: string, answered: number, right: number): QuestionResult => ({
  deckId: 'vax-or-fiction',
  questionId,
  kind: 'binary',
  answered,
  right,
  choices: { true: right, false: answered - right },
});

test('question totals floor positive counts and ignore invalid or non-finite votes', () => {
  const q3 = questionSlide('q3') as Question;
  const aggregate = questionResult('vax-or-fiction', q3, {
    choices: { true: '3.9', false: 2.8, unknown: 99 },
  });
  assert.deepEqual(aggregate, {
    deckId: 'vax-or-fiction',
    questionId: 'q3',
    kind: 'binary',
    answered: 5,
    right: 2,
    choices: { true: 3, false: 2 },
  });
  assert.equal(questionResult('vax-or-fiction', q3, {
    choices: { true: Number.POSITIVE_INFINITY, false: Number.NaN },
  }), null);
});

test('room results skip non-question slides, repeated questions and unanswered questions', () => {
  const run: SlideEntry[] = [
    { id: 'opening', type: 'title' },
    questionSlide('q16'),
    questionSlide('q3'),
    questionSlide('q16'),
    questionSlide('q33'),
    { id: 'finish', type: 'closing' },
  ];
  const aggregates = buildRoomResults('vax-or-fiction', run, {
    q16: { choices: { b: 2 } },
    q3: { choices: { false: 1 } },
    q33: { choices: {} },
  });
  assert.deepEqual(aggregates.map(({ questionId }) => questionId), ['q16', 'q3']);
  assert.deepEqual(aggregates.map(({ answered, right }) => [answered, right]), [[2, 2], [1, 1]]);
  assert.deepEqual(buildRoomResults('vax-or-fiction', null, null), []);
});

test('share and missed ranking handle empty, perfect and limited results', () => {
  const empty = result('empty', 0, 0);
  const perfect = result('perfect', 5, 5);
  const missed = result('missed', 4, 1);
  assert.equal(shareRight(empty), 1);
  assert.equal(shareRight(missed), 0.25);
  assert.deepEqual(rankMostMissed([empty, perfect, missed]).map(({ questionId }) => questionId), ['missed']);
  assert.deepEqual(rankMostMissed([missed], 0), []);
  assert.deepEqual(rankMostMissed([missed], -1), []);
});

test('report rows copy choice counts instead of sharing the live tally object', () => {
  const live = result('q3', 2, 1);
  const report = buildRoomReport('ROOM42', 'test-credential', [live], () => 3);
  assert.equal(report.version, 1);
  assert.equal(report.questions[0].textVersion, 3);
  assert.deepEqual(report.questions[0].choices, { true: 1, false: 1 });

  live.choices.true = 99;
  assert.equal(report.questions[0].choices.true, 1, 'later live-room changes cannot alter a queued report');
  report.questions[0].choices.false = 42;
  assert.equal(live.choices.false, 1, 'report changes cannot alter the live tally');
});

// Guard the debrief's empty-room and citation edges without changing authored clinical content.
import assert from 'node:assert/strict';
import test from 'node:test';

import type { Citation, Question, SlideEntry } from '../../src/data/types';
import { buildDebrief, citationsFor, normalizeSourceUrl } from '../../src/debrief/debrief-model';
import type { QuestionResult } from '../../src/debrief/room-results';

const question: Question = {
  id: 'test-question',
  kind: 'binary',
  statement: 'Example claim for a software test.',
  answer: false,
  reveal: 'Example explanation for a software test.',
};
const run: SlideEntry[] = [{ ...question, type: 'question' }];
const missed: QuestionResult = {
  deckId: 'test-deck',
  questionId: question.id,
  kind: 'binary',
  answered: 5,
  right: 2,
  choices: { true: 3, false: 2 },
};
const citation = (id: string, url: string): Citation => ({
  id,
  publisher: 'Example publisher',
  shortDisplayLine: `Example source ${id}`,
  url,
});

test('a room without answers has no invented percentage or missed claims', () => {
  const model = buildDebrief({ deckId: 'test-deck', deck: null, run, results: [], sample: false });
  assert.equal(model.sample, false);
  assert.equal(model.questionsPlayed, 0);
  assert.equal(model.answers, 0);
  assert.equal(model.pctRightOverall, null);
  assert.deepEqual(model.glance, []);
  assert.deepEqual(model.items, []);
});

test('all-correct answers stay in the room overview without inventing a miss', () => {
  const result: QuestionResult = { ...missed, right: 5, choices: { true: 0, false: 5 } };
  const model = buildDebrief({ deckId: 'test-deck', deck: null, run, results: [result], sample: true });
  assert.equal(model.sample, true);
  assert.equal(model.questionsPlayed, 1);
  assert.equal(model.answers, 5);
  assert.equal(model.pctRightOverall, 100);
  assert.deepEqual(model.glance, [{ questionId: question.id, pctRight: 100, rank: null }]);
  assert.deepEqual(model.items, []);
});

test('question citations take precedence, followed by a legacy source, then deck IDs', () => {
  const inline = citation('inline', 'https://example.org/inline');
  const legacy = citation('legacy', 'https://example.org/legacy');
  const deckSource = citation('deck', 'https://example.org/deck');
  const deck = { citations: [deckSource] };
  assert.deepEqual(citationsFor({ ...question, citations: [inline], source: legacy, sourceIds: ['deck'] }, deck), [inline]);
  assert.deepEqual(citationsFor({ ...question, source: legacy, sourceIds: ['deck'] }, deck), [legacy]);
  assert.deepEqual(citationsFor({ ...question, sourceIds: ['missing', 'deck', 'missing'] }, deck), [deckSource]);
  assert.deepEqual(citationsFor({ ...question, sourceIds: ['missing'] }, deck), []);
});

test('the debrief keeps source labels but links only to HTTPS citations', () => {
  const sources = [
    citation('secure', 'https://example.org/evidence'),
    citation('plain', 'http://example.org/evidence'),
    citation('script', 'javascript:alert(1)'),
  ];
  sources[0].accessedDate = '2026-11-01';
  const model = buildDebrief({
    deckId: 'test-deck',
    deck: { questions: [question], citations: [] },
    run: [{ ...question, citations: sources, type: 'question' }],
    results: [missed],
  });
  assert.equal(model.pctRightOverall, 40);
  assert.equal(model.items.length, 1);
  assert.deepEqual(model.items[0].sources, [
    { label: 'Example source secure', url: 'https://example.org/evidence', accessed: '2026-11-01' },
    { label: 'Example source plain', url: null, accessed: null },
    { label: 'Example source script', url: null, accessed: null },
  ]);
  assert.equal(normalizeSourceUrl('https://www.Example.org/Evidence/index.html?view=1'), 'example.org/evidence');
  assert.equal(normalizeSourceUrl('not a url'), '');
});

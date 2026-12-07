import assert from 'node:assert/strict';
import test from 'node:test';
import type { Question, QuestionKind } from '../../src/data/types';
import { breakAlternatingPatterns, orderStandardModeQuestions } from '../../src/engine/run-order';

function binary(id: string, answer: boolean): Question {
  return { id, reveal: 'because', kind: 'binary', answer };
}

function slide(id: string, kind: QuestionKind, answer?: boolean): Question {
  const question: Question = { id, reveal: 'because', kind };
  if (typeof answer === 'boolean') question.answer = answer;
  return question;
}

function ids(run: readonly { id: string }[]): string[] {
  return run.map((question) => question.id);
}

test('an empty run and a run shorter than four questions stay in order', () => {
  const empty: Question[] = [];
  const copied = breakAlternatingPatterns(empty);
  assert.notEqual(copied, empty);
  assert.deepEqual(copied, []);

  const short = [binary('a', true), binary('b', false), binary('c', true)];
  const result = breakAlternatingPatterns(short);
  assert.notEqual(result, short);
  assert.deepEqual(ids(result), ['a', 'b', 'c']);
  assert.deepEqual(ids(short), ['a', 'b', 'c']);
});

test('true false true false swaps the third and fourth questions into true false false true', () => {
  const run = [binary('a', true), binary('b', false), binary('c', true), binary('d', false)];
  const result = breakAlternatingPatterns(run);

  assert.deepEqual(ids(run), ['a', 'b', 'c', 'd'], 'the input array is left alone');
  assert.deepEqual(ids(result), ['a', 'b', 'd', 'c']);
  assert.equal(result[2], run[3]);
  assert.equal(result[3], run[2]);
  assert.deepEqual(result.map((question) => question.answer), [true, false, false, true]);
});

test('false true false true swaps into false true true false', () => {
  const run = [binary('a', false), binary('b', true), binary('c', false), binary('d', true)];
  assert.deepEqual(ids(breakAlternatingPatterns(run)), ['a', 'b', 'd', 'c']);
});

test('a window that is not alternating is left where it was authored', () => {
  const alreadyBroken = [binary('a', true), binary('b', false), binary('c', false), binary('d', true)];
  const allTrue = [binary('a', true), binary('b', true), binary('c', true), binary('d', true)];
  const pairThenFlip = [binary('a', true), binary('b', true), binary('c', false), binary('d', false)];
  const almost = [binary('a', true), binary('b', false), binary('c', true), binary('d', true)];

  assert.deepEqual(ids(breakAlternatingPatterns(alreadyBroken)), ['a', 'b', 'c', 'd']);
  assert.deepEqual(ids(breakAlternatingPatterns(allTrue)), ['a', 'b', 'c', 'd']);
  assert.deepEqual(ids(breakAlternatingPatterns(pairThenFlip)), ['a', 'b', 'c', 'd']);
  assert.deepEqual(ids(breakAlternatingPatterns(almost)), ['a', 'b', 'c', 'd']);
});

test('a non-boolean answer keeps the window in authored order', () => {
  const missing = [
    binary('a', true),
    binary('b', false),
    slide('c', 'binary'),
    binary('d', false),
  ];
  const numeric = [
    binary('a', true),
    { ...binary('b', false), answer: 0 as unknown as boolean },
    binary('c', true),
    binary('d', false),
  ];
  const text = [
    binary('a', true),
    { ...binary('b', false), answer: 'false' as unknown as boolean },
    binary('c', true),
    binary('d', false),
  ];

  assert.deepEqual(ids(breakAlternatingPatterns(missing)), ['a', 'b', 'c', 'd']);
  assert.deepEqual(ids(breakAlternatingPatterns(numeric)), ['a', 'b', 'c', 'd']);
  assert.deepEqual(ids(breakAlternatingPatterns(text)), ['a', 'b', 'c', 'd']);
});

test('a non-binary question freezes its window, and a later all-binary window still breaks', () => {
  const frozen = [
    binary('a', true),
    binary('b', false),
    slide('c', 'estimate', true),
    binary('d', false),
  ];
  assert.deepEqual(ids(breakAlternatingPatterns(frozen)), ['a', 'b', 'c', 'd']);

  const later = [
    binary('a', true),
    binary('b', false),
    slide('c', 'estimate', true),
    binary('d', false),
    binary('e', true),
    binary('f', false),
    binary('g', true),
    binary('h', false),
  ];
  assert.deepEqual(ids(breakAlternatingPatterns(later)), ['a', 'b', 'c', 'd', 'e', 'g', 'f', 'h']);
});

test('a question with no kind counts as binary, so an alternating legacy run still breaks', () => {
  const legacy = [
    { id: 'a', reveal: 'because', answer: true },
    { id: 'b', reveal: 'because', answer: false },
    { id: 'c', reveal: 'because', answer: true },
    { id: 'd', reveal: 'because', answer: false },
  ] as Question[];
  assert.deepEqual(ids(breakAlternatingPatterns(legacy)), ['a', 'b', 'd', 'c']);
});

test('each alternating window in a longer run breaks, including one the earlier swap creates', () => {
  const twoWindows = [
    binary('a', true), binary('b', false), binary('c', true), binary('d', false),
    binary('e', true), binary('f', false), binary('g', true), binary('h', false),
  ];
  const once = breakAlternatingPatterns(twoWindows);
  assert.deepEqual(ids(once), ['a', 'b', 'd', 'c', 'e', 'f', 'h', 'g']);
  assert.deepEqual(ids(breakAlternatingPatterns(once)), ids(once), 'a second pass finds nothing left to swap');

  // Positions 0-3 are true false true false. Swapping 2 and 3 leaves false true false true
  // at positions 2-5, and the forward scan breaks that new window too.
  const created = [
    binary('a', true), binary('b', false), binary('c', true), binary('d', false),
    binary('e', false), binary('f', true),
  ];
  assert.deepEqual(ids(breakAlternatingPatterns(created)), ['a', 'b', 'd', 'c', 'f', 'e']);
});

test('the legacy alias follows the same order', () => {
  const run = [binary('a', true), binary('b', false), binary('c', true), binary('d', false), binary('e', true)];
  assert.equal(orderStandardModeQuestions, breakAlternatingPatterns);
  assert.deepEqual(ids(orderStandardModeQuestions(run)), ids(breakAlternatingPatterns(run)));
});

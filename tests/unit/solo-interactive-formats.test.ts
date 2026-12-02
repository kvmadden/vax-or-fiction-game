// Solo's interactive formats (Swipe it, Sort it, Match it, Slide it): each gesture becomes a choice token its kind
// already scores, and each format's scoring holds right and wrong answers apart. Pure logic here; the real phone
// screens are played in tests/integration/solo-interactive-formats.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { Question } from '../../src/data/types.ts';
import { isRightChoice, kindEyebrow, questionFormat, rightToken, validChoice, validateKindFields } from '../../src/engine/kinds.ts';
import { KIND_BASE_POINTS, score } from '../../src/engine/scoring.ts';
import { projectPublicQuestion, projectPublicReveal } from '../../src/network/projection.ts';
import {
  matchChoice, matchDisplayOrder, matchPairs, pairUp, slidePosition, slideTicks, sortChoice, sortPlacement, swipeDecision, SWIPE_COMMIT_PX,
} from '../../src/phone/formats/format-logic.ts';

const sort: Question = {
  id: 'sort-1', kind: 'sort', statement: 'Fact or fiction?', reveal: 'r',
  sort: { buckets: ['Fact', 'Fiction'], items: [
    { text: 'One', bucket: 1 }, { text: 'Two', bucket: 0 }, { text: 'Three', bucket: 0 }, { text: 'Four', bucket: 0 },
  ] },
};
const match: Question = {
  id: 'match-1', kind: 'match', statement: 'Match them.', reveal: 'r',
  pairs: [{ left: 'HPV vaccine', right: 'Throat cancers' }, { left: 'Flu vaccine', right: 'Heart attacks' }, { left: 'Tdap', right: 'Whooping cough' }],
};
const swipe: Question = { id: 'swipe-1', kind: 'binary', format: 'swipe', statement: 'Flu shots can’t cause flu.', answer: true, reveal: 'r' };
const slide: Question = {
  id: 'slide-1', kind: 'estimate', format: 'slide', statement: 'How many times higher?', reveal: 'r',
  estimate: { value: 6, unit: 'times', tolerance: 0, ranges: [
    { label: '1–2 times', min: 1, max: 2 }, { label: '2–4 times', min: 2, max: 4 }, { label: '4–8 times', min: 4, max: 8 }, { label: '8–16 times', min: 8, max: 16 },
  ] },
};

test('Swipe it: right is fact, left is fiction, and a short slow drag snaps back', () => {
  assert.equal(swipeDecision(SWIPE_COMMIT_PX + 1), 'true');
  assert.equal(swipeDecision(-(SWIPE_COMMIT_PX + 1)), 'false');
  assert.equal(swipeDecision(40, 0.1), null, 'a nudge is not an answer');
  assert.equal(swipeDecision(40, 1.2), 'true', 'a quick flick commits from a shorter drag');
  assert.equal(swipeDecision(10, 2), null, 'a tap-sized jitter never commits, however fast');
  assert.equal(isRightChoice(swipe, 'true'), true);
  assert.equal(isRightChoice(swipe, 'false'), false);
  assert.equal(questionFormat(swipe), 'swipe');
  assert.equal(kindEyebrow(swipe), 'SWIPE IT');
  assert.equal(score(true, swipe.kind).points, KIND_BASE_POINTS.binary, 'a swipe scores as the true or false it is');
});

test('Sort it: every item must be sorted, and only the full right sort scores', () => {
  assert.doesNotThrow(() => validateKindFields(sort));
  assert.equal(sortChoice([1, 0, null, 0]), null, 'an unsorted item blocks lock in');
  const right = sortChoice([1, 0, 0, 0])!;
  assert.equal(right, 'b-a-a-a');
  assert.equal(rightToken(sort), right);
  assert.equal(isRightChoice(sort, right), true);
  assert.equal(isRightChoice(sort, 'a-a-a-a'), false, 'one item in the wrong bucket misses');
  assert.equal(validChoice(sort, 'b-a-a'), false, 'too few items is not a sort');
  assert.equal(validChoice(sort, 'b-a-a-c'), false, 'there are only two buckets');
  assert.deepEqual(sortPlacement('b-a-a-a', 4), [1, 0, 0, 0]);
  assert.equal(score(true, 'sort').points, 200);
  assert.equal(score(false, 'sort').points, 0);
  assert.throws(() => validateKindFields({ ...sort, sort: { ...sort.sort!, items: sort.sort!.items.map((item) => ({ ...item, bucket: 0 as const })) } }), /each bucket/);
});

test('Match it: pairs stay one to one, and only every pair right scores', () => {
  assert.doesNotThrow(() => validateKindFields(match));
  let pairs: (number | null)[] = [null, null, null];
  pairs = pairUp(pairs, 0, 1);
  pairs = pairUp(pairs, 1, 1);
  assert.deepEqual(pairs, [null, 1, null], 'taking a right item frees its old partner');
  assert.equal(matchChoice(pairs), null, 'an open pair blocks lock in');
  pairs = pairUp(pairUp(pairUp(pairs, 0, 0), 1, 1), 2, 2);
  assert.equal(matchChoice(pairs), 'a-b-c');
  assert.equal(isRightChoice(match, 'a-b-c'), true);
  assert.equal(isRightChoice(match, 'b-a-c'), false);
  assert.equal(validChoice(match, 'a-a-c'), false, 'a right item pairs once');
  assert.deepEqual(matchPairs('c-a-b', 3), [2, 0, 1]);
  for (const seed of ['a', 'tetanus-season-2-q20', 'hepatitis-b-hepatitis-b-q1', 'zzz']) {
    for (const count of [3, 4]) {
      const order = matchDisplayOrder(count, seed);
      assert.deepEqual([...order].sort(), Array.from({ length: count }, (_, index) => index));
      assert.ok(order.every((value, index) => value !== index), `${seed}/${count}: no right item sits across from its partner`);
      assert.deepEqual(matchDisplayOrder(count, seed), order, 'stable for one question');
    }
  }
});

test('Slide it: snaps sit inside the ranges they score as, and the truth lands where the ranges say', () => {
  const projected = projectPublicQuestion(slide, 'occ', 1, 1).question;
  const ticks = slideTicks(projected.options);
  assert.equal(ticks.length, 4 * 4 + 1);
  assert.equal(ticks[0]!.value, 1);
  assert.equal(ticks.at(-1)!.value, 16);
  for (const tick of ticks) {
    const option = projected.options.find((entry) => entry.token === tick.token)!;
    assert.ok(option.min! <= tick.value && tick.value <= option.max!, `${tick.value} is inside ${option.label}`);
  }
  const six = ticks.find((tick) => tick.value === 6)!;
  assert.equal(isRightChoice(slide, six.token), true, 'sliding to 6 scores right');
  assert.equal(isRightChoice(slide, ticks.find((tick) => tick.value === 3)!.token), false, 'sliding to 3 misses');
  assert.equal(slidePosition(projected.options, 6), (2 + 0.5) / 4, 'equal-width ranges: 6 is halfway through the third');
  assert.equal(projectPublicReveal(slide).answerValue, 6, 'the reveal carries the exact value for the slider');
  const { format: _format, ...hosted } = slide;
  assert.equal('answerValue' in projectPublicReveal(hosted), false, 'a hosted estimate never carries the extra reveal key');
  assert.equal(projected.format, 'slide');
});

test('the phone gets what each format needs and no answer key it does not need', () => {
  const sorted = projectPublicQuestion(sort, 'occ', 1, 1);
  assert.deepEqual(sorted.question.sort, { buckets: ['Fact', 'Fiction'], items: ['One', 'Two', 'Three', 'Four'] });
  assert.equal(JSON.stringify(sorted.question).includes('"bucket"'), false, 'which bucket an item belongs in is never sent');
  assert.equal(sorted.decodeChoice('b-a-a-a'), 'b-a-a-a');
  assert.equal(sorted.decodeChoice('b-a-a'), null);
  const matched = projectPublicQuestion(match, 'occ', 1, 1);
  assert.deepEqual(matched.question.match?.lefts, ['HPV vaccine', 'Flu vaccine', 'Tdap']);
  assert.equal(matched.decodeChoice('c-b-a'), 'c-b-a');
  assert.equal(projectPublicQuestion(swipe, 'occ', 1, 1).question.format, 'swipe');
  const plain = projectPublicQuestion({ ...swipe, format: undefined }, 'occ', 1, 1).question;
  assert.equal('format' in plain, false, 'a plain true or false carries no format key over the room wire');
});

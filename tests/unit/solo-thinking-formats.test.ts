// Solo's thinking formats (Spot the mistake, Who's due, Build the answer, Myth meter): each tap becomes a choice token its
// kind scores, right and wrong stay apart, and the answer never travels with the question. Then the content rules for
// the new items in additions.ts: drafts by claude, real citations with quoted support, no COVID-19 outside The big
// picture, and no semicolons or em dashes in anything a player reads.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { Question } from '../../src/data/types.ts';
import { isRightChoice, kindEyebrow, questionFormat, rightToken, validChoice, validateKindFields } from '../../src/engine/kinds.ts';
import { KIND_BASE_POINTS, score } from '../../src/engine/scoring.ts';
import { projectPublicQuestion, projectPublicReveal } from '../../src/network/projection.ts';
import { dueChoice, duePlacement, letterIndex, lockLabel } from '../../src/phone/formats/format-logic.ts';
import { SOLO_ADDITIONS } from '../../src/data/decks/topics/additions.ts';

const spot: Question = {
  id: 'spot-1', kind: 'spot', statement: 'Spot the mistake.', reveal: 'r',
  spot: {
    lines: [
      { who: 'patient', text: 'Question one?' },
      { who: 'pharmacist', text: 'Right answer.' },
      { who: 'patient', text: 'Question two?' },
      { who: 'pharmacist', text: 'Wrong answer.' },
    ],
    mistakeIndex: 3,
    correction: 'The right line.',
  },
};
const due: Question = {
  id: 'due-1', kind: 'due', statement: 'Who is due?', reveal: 'r',
  due: { vaccine: 'Shingrix', patients: [
    { name: 'A', detail: '52. Healthy.', due: true, reason: 'Routine at 50.' },
    { name: 'B', detail: '40. Healthy.', due: false, reason: 'Under 50.' },
    { name: 'C', detail: '64. Past shingles.', due: true, reason: 'Still recommended.' },
  ] },
};
const craft: Question = {
  id: 'craft-1', kind: 'craft', statement: 'Best reply?', reveal: 'r',
  craft: { patientLine: 'I got the flu from the shot.', bestIndex: 2, responses: [
    { text: 'No you did not.', why: 'Dismissive.' },
    { text: 'Inactivated virus.', why: 'Lecture.' },
    { text: 'That sounds rough. The shot can’t give you flu.', why: 'Works.' },
  ] },
};
const meter: Question = {
  id: 'meter-1', kind: 'estimate', format: 'meter', statement: 'What share?', reveal: 'r',
  estimate: { value: 29, unit: '%', tolerance: 0, ranges: [
    { label: '0–20%', min: 0, max: 20 }, { label: '20–40%', min: 20, max: 40 }, { label: '40–60%', min: 40, max: 60 },
    { label: '60–80%', min: 60, max: 80 }, { label: '80–100%', min: 80, max: 100 },
  ] },
};

test('Spot the mistake scores only the wrong pharmacist line, and a patient line is never a choice', () => {
  validateKindFields(spot);
  assert.equal(rightToken(spot), 'd');
  assert.equal(isRightChoice(spot, 'd'), true);
  assert.equal(isRightChoice(spot, 'b'), false, 'a correct pharmacist line is a miss');
  assert.equal(validChoice(spot, 'a'), false, 'a patient line cannot be picked');
  assert.equal(validChoice(spot, 'c'), false);
  assert.equal(score(true, 'spot').points, KIND_BASE_POINTS.spot);
  assert.equal(score(false, 'spot').points, 0);
  assert.equal(kindEyebrow(spot), 'SPOT THE MISTAKE');
  assert.throws(() => validateKindFields({ ...spot, spot: { ...spot.spot!, mistakeIndex: 0 } }), /pharmacist line/);
});

test('Who’s due scores the whole set of calls, including none due, and any one wrong card is a miss', () => {
  validateKindFields(due);
  assert.equal(rightToken(due), 'a-b-a');
  assert.equal(dueChoice([true, false, true]), 'a-b-a');
  assert.equal(isRightChoice(due, dueChoice([true, false, true])), true);
  assert.equal(isRightChoice(due, dueChoice([true, true, true])), false, 'marking a not-due card due misses');
  assert.equal(isRightChoice(due, dueChoice([true, false, false])), false, 'missing a due card misses');
  assert.equal(validChoice(due, dueChoice([false, false, false])), true, 'none due is a valid answer');
  assert.equal(validChoice(due, 'a-b'), false, 'a token of the wrong length is not');
  assert.deepEqual(duePlacement('a-b-a', 3), [true, false, true]);
  assert.equal(duePlacement('a-c-a', 3), null);
  assert.equal(lockLabel(0, 3), 'Lock in: none due');
  assert.equal(lockLabel(3, 3), 'Lock in: all due');
  assert.equal(lockLabel(2, 3), 'Lock in: 2 due');
  const allDue: Question = { ...due, due: { ...due.due!, patients: due.due!.patients.map((patient) => ({ ...patient, due: true })) } };
  const noneDue: Question = { ...due, due: { ...due.due!, patients: due.due!.patients.map((patient) => ({ ...patient, due: false })) } };
  assert.equal(isRightChoice(allDue, 'a-a-a'), true);
  assert.equal(isRightChoice(noneDue, 'b-b-b'), true);
  assert.equal(score(true, 'due').points, KIND_BASE_POINTS.due);
});

test('Build the answer scores the best reply only', () => {
  validateKindFields(craft);
  assert.equal(rightToken(craft), 'c');
  assert.equal(isRightChoice(craft, 'c'), true);
  assert.equal(isRightChoice(craft, 'a'), false);
  assert.equal(isRightChoice(craft, 'b'), false);
  assert.equal(validChoice(craft, 'd'), false);
  assert.equal(score(true, 'craft').points, KIND_BASE_POINTS.craft);
  assert.equal(letterIndex('c'), 2);
  assert.equal(letterIndex('cc'), null);
});

test('Myth meter is an estimate on a slider: its own format, scored by the range the true figure sits in', () => {
  validateKindFields(meter);
  assert.equal(questionFormat(meter), 'meter');
  assert.equal(kindEyebrow(meter), 'MYTH METER');
  assert.equal(rightToken(meter), 'b', '29% sits in 20 to 40');
  assert.equal(isRightChoice(meter, 'b'), true);
  assert.equal(isRightChoice(meter, 'a'), false);
  assert.equal(projectPublicReveal(meter).answerValue, 29, 'the reveal carries the exact figure for the slider');
  assert.equal(projectPublicQuestion(meter, 'i', 1, 1).question.format, 'meter');
});

test('the question on the wire never carries the answer, and the reveal carries what it teaches', () => {
  const spotWire = JSON.stringify(projectPublicQuestion(spot, 'i', 1, 1).question);
  assert.ok(!spotWire.includes('mistakeIndex') && !spotWire.includes('The right line.'), 'no mistake index or correction before the reveal');
  assert.deepEqual(projectPublicReveal(spot).formatNotes, { correction: 'The right line.' });
  const dueWire = JSON.stringify(projectPublicQuestion(due, 'i', 1, 1).question);
  assert.ok(!dueWire.includes('"due":true') && !dueWire.includes('Routine at 50.'), 'no due flags or reasons before the reveal');
  assert.deepEqual(projectPublicReveal(due).formatNotes?.notes, ['Routine at 50.', 'Under 50.', 'Still recommended.']);
  const craftWire = JSON.stringify(projectPublicQuestion(craft, 'i', 1, 1).question);
  assert.ok(!craftWire.includes('Dismissive.') && !craftWire.includes('bestIndex'), 'no whys or best index before the reveal');
  assert.equal(projectPublicReveal(craft).formatNotes?.notes?.length, 3);
  const decode = projectPublicQuestion(due, 'i', 1, 1).decodeChoice;
  assert.equal(decode('b-b-b'), 'b-b-b');
  assert.equal(decode('x-b-b'), null);
});

// Content rules for new items (Kevin, 2026-11-12).
const playerText = (question: Question): string[] => [
  question.statement ?? '', question.reveal, question.takeaway ?? '',
  ...(question.spot ? [...question.spot.lines.map((line) => line.text), question.spot.correction] : []),
  ...(question.due ? [question.due.vaccine, ...question.due.patients.flatMap((patient) => [patient.name, patient.detail, patient.reason])] : []),
  ...(question.craft ? [question.craft.patientLine, ...question.craft.responses.flatMap((response) => [response.text, response.why])] : []),
];

test('every new item is a valid draft by claude, cited, with quoted support for review', () => {
  assert.ok(SOLO_ADDITIONS.length >= 9, `SOLO_ADDITIONS_COVERAGE items=${SOLO_ADDITIONS.length}`);
  console.log(`SOLO_ADDITIONS_COVERAGE items=${SOLO_ADDITIONS.length}`);
  for (const { question, support, topic } of SOLO_ADDITIONS) {
    validateKindFields(question);
    assert.deepEqual(question.review, { draft: true, author: 'claude' }, `${question.id} is marked draft by claude`);
    assert.ok((question.citations ?? []).length > 0, `${question.id} cites a source`);
    for (const citation of question.citations ?? []) assert.match(citation.url ?? '', /^https:\/\//, `${question.id} cites by URL`);
    assert.ok(support.length > 0, `${question.id} lists its supporting quotes`);
    for (const quote of support) assert.ok(quote.quote.length > 20 && quote.url.length > 0, `${question.id} quote is real text`);
    if (topic !== 'big-picture') {
      assert.ok(!/covid|sars-cov/i.test(JSON.stringify(question)), `${question.id}: no COVID-19 content outside The big picture`);
    }
  }
});

test('no new player-facing text uses a semicolon or an em dash', () => {
  const offenders: string[] = [];
  for (const { question } of SOLO_ADDITIONS) {
    for (const text of playerText(question)) if (/[;—]/.test(text)) offenders.push(`${question.id}: ${text}`);
  }
  assert.deepEqual(offenders, []);
});

test('the check above sees a semicolon and an em dash when they are there', () => {
  const planted: Question = { ...spot, reveal: 'One; two — three' };
  assert.equal(playerText(planted).some((text) => /[;—]/.test(text)), true);
});

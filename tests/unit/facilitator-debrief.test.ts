// Facilitator debrief (frontline readiness, 2026-11-13): the top-3 ranking, the sample room, and the rule that every
// practice reply is an approved Counter intelligence line with a reviewed, sourced claim.
import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { flagshipDeck } from '../../src/data/decks/flagship';
import { vaxOrFictionDeck } from '../../src/data/decks/vax-or-fiction';
import type { Question } from '../../src/data/types';
import { COUNTER_REPLIES, QUESTION_REPLY_MAP } from '../../src/debrief/counter-replies.generated';
import { buildDebrief, citationsFor, debriefHeadline, normalizeSourceUrl } from '../../src/debrief/debrief-model';
import { DebriefView } from '../../src/debrief/DebriefView';
import { buildRoomResults, rankMostMissed, type QuestionResult } from '../../src/debrief/room-results';
import { SAMPLE_ROOM, sampleRun } from '../../src/debrief/sample-room';

const r = (questionId: string, answered: number, right: number): QuestionResult => ({
  deckId: 'vax-or-fiction', questionId, kind: 'binary', answered, right, choices: { true: right, false: answered - right },
});

test('the top 3 are the lowest share right, ties going to the bigger sample, then run order', () => {
  const ranked = rankMostMissed([
    r('a', 10, 8), // 80%
    r('b', 10, 3), // 30%
    r('c', 4, 1), //  25%
    r('d', 10, 10), // all right: never a miss
    r('e', 20, 6), // 30%, more answers than b
    r('f', 10, 3), // 30%, same as b, later in the run
    r('g', 0, 0), // nobody answered
  ]);
  assert.deepEqual(ranked.map((result) => result.questionId), ['c', 'e', 'b']);
  assert.deepEqual(rankMostMissed([r('a', 5, 5), r('b', 3, 3)]), [], 'a room that got everything right has no misses');
  assert.equal(rankMostMissed([r('a', 5, 1), r('b', 5, 2), r('c', 5, 3), r('d', 5, 4)], 3).length, 3, 'capped at three');
  assert.deepEqual(rankMostMissed([r('a', 5, 1), r('b', 5, 4)], 3).map((result) => result.questionId), ['a', 'b'], 'fewer than three when fewer were missed');
});

test('the headline says how many misses the room actually has', () => {
  assert.equal(debriefHeadline(3), 'The 3 claims your team got most wrong');
  assert.equal(debriefHeadline(2), 'The 2 claims your team got most wrong');
  assert.equal(debriefHeadline(1), 'The claim your team got most wrong');
  assert.equal(debriefHeadline(0), 'Your team got every claim right');
});

const sampleModel = () => {
  const run = sampleRun(vaxOrFictionDeck);
  const results = buildRoomResults(SAMPLE_ROOM.deckId, run, SAMPLE_ROOM.tallies);
  return buildDebrief({ deckId: SAMPLE_ROOM.deckId, deck: vaxOrFictionDeck, run, results, sample: true });
};

test('the sample room debriefs its three worst claims, with a practice reply only where a sourced line matches', () => {
  const run = sampleRun(vaxOrFictionDeck);
  assert.equal(run.length, vaxOrFictionDeck.modes.demo.questionIds.length, 'the sample plays the whole Teams demo set');
  for (const [id, tally] of Object.entries(SAMPLE_ROOM.tallies)) {
    const answered = Object.values(tally.choices).reduce((sum, n) => sum + n, 0);
    assert.ok(answered <= SAMPLE_ROOM.phones, `${id}: ${answered} answers from ${SAMPLE_ROOM.phones} phones`);
  }
  const model = sampleModel();
  assert.equal(model.sample, true);
  assert.deepEqual(model.items.map((item) => [item.questionId, item.pctRight]), [['q16', 29], ['q33', 36], ['q25', 43]]);
  // q33 is about flu deaths. Counter intelligence's only burden line is about hospital stays from another page, so no line.
  assert.deepEqual(model.items.map((item) => item.reply?.choiceId ?? null), [null, null, 'concern.offer-facts']);
  for (const item of model.items) {
    assert.ok(item.claim.length > 0);
    assert.ok(item.answerChip && item.answerText, `${item.questionId} has an answer`);
    assert.ok(item.sources.length > 0 && item.sources.every((source) => source.url?.startsWith('https://')), `${item.questionId} cites an https source`);
    assert.equal(item.split.reduce((sum, segment) => sum + segment.count, 0), item.answered, 'the bar adds up to the answers');
  }
});

test('a binary split shows the true and false votes, with the right side marked', () => {
  const run = [{ ...vaxOrFictionDeck.questions.find((q) => q.id === 'q3')!, type: 'question' } as Question];
  const results = buildRoomResults('vax-or-fiction', run, { q3: { choices: { true: 9, false: 4 } } });
  const [item] = buildDebrief({ deckId: 'vax-or-fiction', deck: vaxOrFictionDeck, run, results }).items;
  assert.deepEqual(item.split, [{ label: 'True', count: 9, right: false }, { label: 'False', count: 4, right: true }]);
  assert.equal(item.answerChip, 'Answer · False');
  assert.equal(item.reply, null, 'no Counter line shares a source with q3');
});

test('a reply attaches only when the room question reads the same and cites the same source', () => {
  const q25 = { ...vaxOrFictionDeck.questions.find((q) => q.id === 'q25')!, type: 'question' } as Question;
  const results = buildRoomResults('vax-or-fiction', [q25], { q25: { choices: { a: 4, b: 3, c: 5 } } });
  const right = buildDebrief({ deckId: 'vax-or-fiction', deck: vaxOrFictionDeck, run: [q25], results }).items[0];
  assert.equal(right.reply?.choiceId, 'concern.offer-facts');
  // The same id under another deck is another claim. No reply, never the wrong one.
  assert.equal(buildDebrief({ deckId: 'flagship', deck: flagshipDeck, run: [q25], results }).items[0].reply, null);
  assert.equal(buildDebrief({ deckId: 'vax-or-fiction', deck: null, run: [q25], results }).items[0].reply, null);
  // Same words, but the question now cites another page: the line no longer practices its source, so it drops.
  const moved = { ...q25, sourceIds: ['flu-burden-2024-25'] } as Question;
  assert.equal(buildDebrief({ deckId: 'vax-or-fiction', deck: vaxOrFictionDeck, run: [moved], results }).items[0].reply, null);
});

test('the rendered sample says it is not real data, and a live room does not', () => {
  const sample = renderToStaticMarkup(React.createElement(DebriefView, { model: sampleModel() }));
  assert.match(sample, /Sample room, not real data/);
  assert.match(sample, /The 3 claims your team got most wrong/);
  const live = renderToStaticMarkup(React.createElement(DebriefView, { model: { ...sampleModel(), sample: false } }));
  assert.doesNotMatch(live, /not real data/);
});

test('every mapped reply is a real hosted question and an approved, sourced Counter intelligence line', () => {
  const decks = new Map([[vaxOrFictionDeck.id, vaxOrFictionDeck], [flagshipDeck.id, flagshipDeck]]);
  const keys = Object.keys(QUESTION_REPLY_MAP);
  assert.ok(keys.length >= 2, 'the map was read');
  for (const key of keys) {
    const [deckId, questionId] = key.split(':');
    assert.ok(decks.get(deckId)?.questions.some((question) => question.id === questionId), `${key} is a hosted question`);
    const reply = COUNTER_REPLIES[QUESTION_REPLY_MAP[key]];
    assert.ok(reply, `${key} resolves to a generated reply`);
    assert.ok(reply.staffLine && reply.patientLine && reply.patientReply);
    assert.ok(reply.claims.length > 0, `${key}'s reply cites a claim`);
    for (const claim of reply.claims) {
      assert.match(claim.url, /^https:\/\//);
      assert.ok(claim.reviewedBy && claim.reviewedOn && claim.org && claim.title, `${claim.id} is stamped and sourced`);
    }
  }
});

test('no practice reply carries COVID content (Kevin, 2026-11-01)', () => {
  const covid = /covid|sars-?cov|coronavirus/i;
  assert.ok(Object.keys(COUNTER_REPLIES).length > 0);
  for (const [ref, reply] of Object.entries(COUNTER_REPLIES)) assert.doesNotMatch(JSON.stringify(reply), covid, ref);
});

test('every claim-to-practice mapping practices the same fact: the Counter line cites a claim from the same source page', () => {
  const decks = new Map([[vaxOrFictionDeck.id, vaxOrFictionDeck], [flagshipDeck.id, flagshipDeck]]);
  const mismatched: string[] = [];
  let checked = 0;
  for (const [key, ref] of Object.entries(QUESTION_REPLY_MAP)) {
    const [deckId, questionId] = key.split(':');
    const deck = decks.get(deckId)!;
    const question = deck.questions.find((entry) => entry.id === questionId)!;
    const questionSources = new Set(citationsFor(question, deck).map((citation) => normalizeSourceUrl(citation.url)).filter(Boolean));
    const reply = COUNTER_REPLIES[ref];
    checked += 1;
    if (!reply.claims.some((claim) => questionSources.has(normalizeSourceUrl(claim.url)))) {
      mismatched.push(`${key} -> ${ref} (${reply.claims.map((claim) => claim.id).join(', ')})`);
    }
  }
  assert.ok(checked > 0, 'the map was read');
  assert.deepEqual(mismatched, [], 'a practice line must cite a claim from the same source as the question it sits under');
});

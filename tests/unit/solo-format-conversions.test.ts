// Solo format conversions (src/data/decks/topics/conversions.ts). Medical accuracy is the hard rule: every derived
// item names an existing true-or-false original in its own topic, keeps that original's explanation, takeaway and
// citations, adds no number its sources do not already state and no COVID-19 content (outside The big picture, by Kevin's ruling), and leaves the original
// itself untouched in its deck. The pharmacist review sheet is regenerated from the same file and must be current.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { SOLO_DECKS, SOLO_TOPICS } from '../../src/data/decks/topics/index.ts';
import { SOLO_CONVERSIONS } from '../../src/data/decks/topics/conversions.ts';
import { dealTopicRound, loadSoloPool } from '../../src/solo/solo-game.ts';
import { isRightChoice, kindOptions, questionKind, rightToken, validateKindFields } from '../../src/engine/kinds.ts';
import { SHEET_PATH, buildConversionSheet } from '../../scripts/format-conversions-sheet.ts';
import type { Question } from '../../src/data/types.ts';

const poolId = (key: string) => key.replace(':', '-');
const COVID_TOPIC = 'big-picture';
const deckQuestion = async (key: string): Promise<Question | undefined> => {
  const [deckId, questionId] = key.split(':') as [string, string];
  const deck = await SOLO_DECKS[deckId]?.();
  return deck?.questions.find((entry) => entry.id === questionId);
};

/** Small numbers the decks spell out in words. */
const WORDS: Record<number, string[]> = {
  1: ['one', 'single'], 2: ['two', 'twice'], 3: ['three'], 4: ['four'], 5: ['five'], 6: ['six', 'sixfold'], 7: ['seven', 'a week'], 10: ['ten'], 50: ['half'],
};
const plain = (text: string) => text.replace(/(\d),(\d{3})/g, '$1$2');
function stated(value: number, raw: string): boolean {
  const text = plain(raw);
  const digits = new RegExp(`(?<![\\d.])${String(value).replace('.', '\\.')}(?![\\d])`);
  return digits.test(text) || (WORDS[value] ?? []).some((word) => new RegExp(`\\b${word}\\b`, 'i').test(text));
}
const numbersIn = (text: string) => [...plain(text).matchAll(/\d+(?:\.\d+)?/g)].map((match) => Number(match[0]));
const textOf = (question: Question) => [question.statement, question.scenario, question.reveal, question.takeaway, ...(question.statements ?? []), ...(question.choices ?? []), ...(question.steps ?? [])]
  .filter(Boolean).join(' ');

test('every derived item references an existing true-or-false original in its own topic, with its citations', async () => {
  let checked = 0;
  const seen = new Set<string>();
  for (const conversion of SOLO_CONVERSIONS) {
    assert.equal(seen.has(conversion.derivedFrom), false, `${conversion.derivedFrom} is converted once`);
    seen.add(conversion.derivedFrom);
    const topic = SOLO_TOPICS.find((entry) => entry.id === conversion.topic);
    assert.ok(topic, `${conversion.derivedFrom} names a real topic, ${conversion.topic}`);
    const picks = new Set(topic.picks.map(([deckId, questionId]) => `${deckId}:${questionId}`));
    for (const key of [conversion.derivedFrom, ...(conversion.absorbs ?? []), ...(conversion.alsoFrom ?? [])]) {
      assert.ok(picks.has(key), `${key} is one of ${topic.id}'s own picks`);
      const original = await deckQuestion(key);
      assert.ok(original, `${key} exists in its deck`);
      // True-or-false everywhere, except What to say, whose originals are which-reply-is-better scenarios.
      const kind = questionKind(original);
      assert.ok(kind === 'binary' || (kind === 'which-patient' && topic.id === 'what-to-say'), `${key} is still its original kind in its deck, so the original is recoverable`);
      if (kind === 'binary') assert.equal(typeof original.answer, 'boolean', `${key} keeps its answer in its deck`);
      else assert.ok(Number.isInteger(original.bestIndex), `${key} keeps its answer in its deck`);
    }
    const source = (await deckQuestion(conversion.derivedFrom))!;
    const pool = await loadSoloPool(topic);
    const derived = pool.questions.find((entry) => entry.id === poolId(conversion.derivedFrom));
    assert.ok(derived, `${conversion.derivedFrom} plays in ${topic.id}`);
    assert.equal(derived.derivedFrom, conversion.derivedFrom, 'tagged with its original id');
    assert.equal(derived.kind, conversion.fields.kind);
    assert.equal(pool.meta.get(derived.id)?.kind ?? derived.kind, derived.kind, 'the dealer reads the new format, not the bank record\'s old one');
    assert.equal(derived.reveal, source.reveal, `${derived.id} keeps its explanation`);
    assert.equal(derived.takeaway, source.takeaway, `${derived.id} keeps its takeaway`);
    if (derived.kind !== 'binary') assert.equal('answer' in derived, false, `${derived.id} carries no true-or-false answer`);
    else assert.equal(typeof derived.answer, 'boolean', `${derived.id} carries its answer`);
    assert.equal('choices' in derived && derived.kind !== 'which-patient', false, `${derived.id} drops the old reply lines`);
    const sourcePooled = (await loadSoloPool(topic)).questions.find((entry) => entry.id === derived.id)!;
    const sourceCitations = (source.sourceIds ?? []);
    assert.ok(sourceCitations.length > 0 || (source.citations ?? []).length > 0, `${conversion.derivedFrom} has a citation to keep`);
    for (const citationId of sourceCitations) {
      assert.ok(derived.citations?.some((citation) => citation.id === citationId && citation.url), `${derived.id} keeps citation ${citationId}`);
    }
    assert.ok(sourcePooled.citations?.length, `${derived.id} shows citations`);
    for (const key of [...(conversion.absorbs ?? []), ...(conversion.alsoFrom ?? [])]) {
      for (const citationId of (await deckQuestion(key))?.sourceIds ?? []) {
        assert.ok(derived.citations?.some((citation) => citation.id === citationId), `${derived.id} cites ${key}'s ${citationId} too`);
      }
    }
    assert.doesNotThrow(() => validateKindFields(derived), `${derived.id} is a valid ${derived.kind}`);
    checked += 1;
  }
  console.log(`SOLO_CONVERSION_COVERAGE conversions=${checked}`);
  assert.equal(checked, SOLO_CONVERSIONS.length);
  assert.ok(checked >= 30, `the check saw the conversions, ${checked}`);
});

test('a pick-the-myth takes its myth from a false original and its truths from the items it absorbs', async () => {
  let myths = 0;
  for (const conversion of SOLO_CONVERSIONS.filter((entry) => entry.fields.kind === 'myth-among-three')) {
    myths += 1;
    const source = (await deckQuestion(conversion.derivedFrom))!;
    if (questionKind(source) === 'binary') assert.equal(source.answer, false, `${conversion.derivedFrom}, the myth's source, is false`);
    else {
      const fields = conversion.fields as Question;
      const myth = fields.statements![fields.mythIndex!]!;
      const wrongLines = source.choices!.filter((_, index) => index !== source.bestIndex);
      const words = (text: string) => new Set(text.toLowerCase().match(/[a-z]{4,}/g) ?? []);
      const overlap = (a: string, b: string) => [...words(a)].filter((word) => words(b).has(word)).length;
      const wrong = Math.max(...wrongLines.map((line) => overlap(myth, line)));
      assert.ok(wrong > overlap(myth, source.choices![source.bestIndex!]!), `${conversion.derivedFrom}: the myth restates the reply the original marks wrong, not the better one`);
    }
    assert.equal(conversion.absorbs?.length, 2, `${conversion.derivedFrom} names the two items behind its true statements`);
  }
  assert.ok(myths >= 4, `saw ${myths} pick-the-myth conversions`);
});

test('converted text adds no number its sources do not state, and no COVID-19 content outside The big picture', async () => {
  let numbers = 0;
  let covidChecked = 0;
  for (const conversion of SOLO_CONVERSIONS) {
    const sources = await Promise.all([conversion.derivedFrom, ...(conversion.absorbs ?? []), ...(conversion.alsoFrom ?? [])].map(deckQuestion));
    const sourceText = sources.map((question) => textOf(question!)).join(' ');
    // The big picture is the one topic that may carry COVID-19 (Kevin, 2026-11-12: "You can include covid in the big
    // picture."). Everywhere else the rule stands.
    const covidAllowed = conversion.topic === COVID_TOPIC;
    if (!covidAllowed) assert.doesNotMatch(sourceText, /covid|sars-cov/i, `${conversion.derivedFrom} draws on no COVID-19 item`);
    const fields = conversion.fields as Question;
    const newText = [fields.statement, fields.scenario, ...(fields.statements ?? []), ...(fields.choices ?? []), ...(fields.steps ?? []),
      ...(fields.sort ? [...fields.sort.buckets, ...fields.sort.items.map((item) => item.text)] : []),
      ...(fields.pairs ?? []).flatMap((pair) => [pair.left, pair.right])].filter(Boolean).join(' ');
    if (!covidAllowed) assert.doesNotMatch(newText, /covid|sars-cov/i, `${conversion.derivedFrom} adds no COVID-19 content`);
    else covidChecked += 1;
    assert.doesNotMatch(newText, /[;—]/, `${conversion.derivedFrom} uses no semicolon or em dash`);
    const claimed = [...numbersIn(newText), ...(fields.estimate ? [fields.estimate.value, ...numbersIn(fields.estimate.unit ?? '')] : [])];
    for (const value of claimed) {
      numbers += 1;
      assert.ok(stated(value, sourceText), `${conversion.derivedFrom} states ${value}, which its sources do not`);
    }
  }
  assert.ok(numbers >= 15, `the check saw the numbers, ${numbers}`);
  assert.ok(covidChecked >= 1, 'the big picture exception was exercised');
});

test('the number check is live: an invented number fails it', () => {
  assert.equal(stated(6, 'heart-attack risk rose sixfold'), true);
  assert.equal(stated(9, 'heart-attack risk rose sixfold'), false);
  assert.equal(stated(15, 'About 15% of cervical cancers'), true);
  assert.equal(stated(5, 'About 15% of cervical cancers'), false);
});

test('absorbed items leave the round, and so does every twin of their concepts', async () => {
  let absorbed = 0;
  for (const conversion of SOLO_CONVERSIONS.filter((entry) => entry.absorbs)) {
    const pool = await loadSoloPool(SOLO_TOPICS.find((topic) => topic.id === conversion.topic)!);
    const concepts = new Set(conversion.absorbs!.map((key) => pool.meta.get(poolId(key))?.conceptId ?? poolId(key)));
    for (const key of conversion.absorbs!) {
      absorbed += 1;
      assert.ok(pool.questions.some((question) => question.id === poolId(key)), `${key} stays listed, so it returns if the conversion goes`);
      assert.equal(pool.sequence.includes(poolId(key)), false, `${key} no longer plays on its own`);
    }
    const history: string[][] = [];
    for (let play = 0; play < 4; play += 1) {
      const ids = dealTopicRound(pool, play, history);
      history.push(ids);
      const repeats = ids.filter((id) => id !== poolId(conversion.derivedFrom) && concepts.has(pool.meta.get(id)?.conceptId ?? id));
      assert.deepEqual(repeats, [], `${conversion.topic} play ${play} repeats a fact ${conversion.derivedFrom} already states`);
    }
  }
  assert.ok(absorbed >= 8, `saw ${absorbed} absorbed items`);
});

test('every converted item scores: its own key is right and another choice is wrong', async () => {
  for (const conversion of SOLO_CONVERSIONS) {
    const pool = await loadSoloPool(SOLO_TOPICS.find((topic) => topic.id === conversion.topic)!);
    const derived = pool.questions.find((entry) => entry.id === poolId(conversion.derivedFrom))!;
    const key = rightToken(derived);
    assert.equal(isRightChoice(derived, key), true, `${derived.id}: its own key scores right`);
    const other = derived.kind === 'order' || derived.kind === 'match'
      ? key.split('-').reverse().join('-')
      : derived.kind === 'sort'
      ? key.split('-').map((part, index) => (index === 0 ? (part === 'a' ? 'b' : 'a') : part)).join('-')
      : (kindOptions(derived) ?? []).map((option) => option.token).find((token) => !isRightChoice(derived, token));
    assert.ok(other && !isRightChoice(derived, other), `${derived.id}: another choice scores wrong`);
  }
});

// The review sheet lives under docs/review, which stays in the development repository, so the public copy skips this.
test('the pharmacist review sheet is current with the conversions', { skip: !existsSync(SHEET_PATH) && 'the review sheet is not in this copy' }, async () => {
  assert.equal(readFileSync(SHEET_PATH, 'utf8'), await buildConversionSheet(), 'run node --import tsx scripts/format-conversions-sheet.ts');
  assert.equal((readFileSync(SHEET_PATH, 'utf8').match(/^### /gm) ?? []).length, SOLO_CONVERSIONS.length, 'one entry per conversion');
});

test('a swipe plays its original statement and answer word for word', async () => {
  let swipes = 0;
  for (const conversion of SOLO_CONVERSIONS.filter((entry) => (entry.fields as Question).format === 'swipe')) {
    swipes += 1;
    const source = (await deckQuestion(conversion.derivedFrom))!;
    const fields = conversion.fields as Question;
    assert.equal(fields.kind, 'binary', `${conversion.derivedFrom} swipes a true or false`);
    if (questionKind(source) === 'binary') {
      assert.equal(fields.statement, source.statement, `${conversion.derivedFrom} keeps its words`);
      assert.equal(fields.answer, source.answer, `${conversion.derivedFrom} keeps its answer`);
    }
  }
  assert.ok(swipes >= 8, `saw ${swipes} swipes`);
});

test('a slide keeps its estimate, and every snap on the slider scores as the range it sits in', async () => {
  const { slideTicks } = await import('../../src/phone/formats/format-logic.ts');
  let slides = 0;
  for (const conversion of SOLO_CONVERSIONS.filter((entry) => (entry.fields as Question).format === 'slide')) {
    slides += 1;
    const fields = conversion.fields as Question;
    assert.equal(fields.kind, 'estimate');
    const options = kindOptions(fields) ?? [];
    const ticks = slideTicks(options);
    assert.ok(ticks.length >= options.length * 4, `${conversion.derivedFrom} has snaps in every range`);
    for (const tick of ticks) {
      const range = options.find((option) => option.token === tick.token)!;
      assert.ok(range.min! <= tick.value && tick.value <= range.max!, `${conversion.derivedFrom}: ${tick.value} shows inside ${range.label}`);
    }
    // The snap nearest the true value scores right.
    const truth = fields.estimate!.value;
    const nearest = ticks.reduce((best, tick) => (Math.abs(tick.value - truth) < Math.abs(best.value - truth) ? tick : best));
    assert.equal(isRightChoice(fields, nearest.token), true, `${conversion.derivedFrom}: sliding to ${nearest.value} scores right`);
  }
  assert.ok(slides >= 6, `saw ${slides} slides`);
});

test('a fact-or-fiction sort puts each item in Fact exactly when its source is true', async () => {
  let items = 0;
  for (const conversion of SOLO_CONVERSIONS.filter((entry) => entry.fields.kind === 'sort')) {
    const fields = conversion.fields as Question;
    const sources = [conversion.derivedFrom, ...(conversion.absorbs ?? [])];
    assert.equal(fields.sort!.items.length, sources.length, `${conversion.derivedFrom}: one item per source`);
    if (fields.sort!.buckets.join() !== 'Fact,Fiction') continue;
    for (const [index, key] of sources.entries()) {
      items += 1;
      const source = (await deckQuestion(key))!;
      assert.equal(fields.sort!.items[index]!.bucket, source.answer ? 0 : 1, `${key}: its item goes in ${source.answer ? 'Fact' : 'Fiction'}`);
    }
  }
  assert.ok(items >= 8, `saw ${items} sorted items`);
});

test('a match restates one source per pair', async () => {
  let pairs = 0;
  for (const conversion of SOLO_CONVERSIONS.filter((entry) => entry.fields.kind === 'match')) {
    const fields = conversion.fields as Question;
    const sources = [conversion.derivedFrom, ...(conversion.absorbs ?? [])];
    assert.ok(sources.length === 1 || sources.length === fields.pairs!.length, `${conversion.derivedFrom}: one source, or one source per pair`);
    pairs += fields.pairs!.length;
  }
  assert.ok(pairs >= 3, `saw ${pairs} pairs`);
});

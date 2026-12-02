// Solo format mix (Kevin, 2026-11-12: "I want to believe it, but idk. It needs to really feel like variety.", then "I
// don't want any question type to be more than 33% of any question type."). In every topic's round no one format is
// more than a third of the questions and at least four formats play, and every dealt round keeps a format to two in a
// row and opens on at least two formats. Runs the real topics through solo-game.ts's own
// loadSoloPool and dealTopicRound, the path a Run round takes. RED on main b8661373, where HPV, Hepatitis B and The
// big picture were all true or false and What to say was 18 of 19 which-reply-is-better. Formats are what a player
// sees (engine/kinds.ts questionFormat): a swipe and a slide count apart from true or false and estimate, and the
// interactive formats (Swipe, Sort, Match, Slide) must reach every topic.
import test from 'node:test';
import assert from 'node:assert/strict';
import { dealTopicRound, loadSoloPool } from '../../src/solo/solo-game.ts';
import { SOLO_TOPICS } from '../../src/data/decks/topics/index.ts';
import { questionFormat } from '../../src/engine/kinds.ts';

/** The topics that cannot meet a target yet, and why. Anything not named here meets every target. None today: The big
 *  picture met both once Kevin allowed COVID-19 content there (2026-11-12) and a COVID-19 item became a swipe. */
const CAP_EXEMPT: Record<string, string> = {};
const FORMAT_COUNT_EXEMPT: Record<string, string> = {};
const MAX_SHARE = 1 / 3;
const MIN_FORMATS = 4;
const MAX_RUN = 2;

function longestRun(kinds: readonly string[]): number {
  let longest = 0;
  let run = 0;
  kinds.forEach((kind, index) => {
    run = index > 0 && kinds[index - 1] === kind ? run + 1 : 1;
    longest = Math.max(longest, run);
  });
  return longest;
}

/** The shortest longest run the counts allow once the first three must mix. */
function shortestPossibleRun(kinds: readonly string[]): number {
  const counts = new Map<string, number>();
  for (const kind of kinds) counts.set(kind, (counts.get(kind) ?? 0) + 1);
  const dominant = Math.max(...counts.values());
  const others = kinds.length - dominant;
  if (others === 0) return dominant;
  return Math.max(Math.ceil(dominant / (others + 1)), Math.ceil((dominant - 2) / others));
}

function largestShare(kinds: readonly string[]): { kind: string; count: number } {
  const counts = new Map<string, number>();
  for (const kind of kinds) counts.set(kind, (counts.get(kind) ?? 0) + 1);
  const [kind, count] = [...counts].sort((a, b) => b[1] - a[1])[0] ?? ['', 0];
  return { kind, count };
}

test('every topic round keeps each format to a third of its questions and plays at least four formats', async () => {
  const failures: string[] = [];
  const lines: string[] = [];
  for (const topic of SOLO_TOPICS) {
    const pool = await loadSoloPool(topic);
    const byId = new Map(pool.questions.map((question) => [question.id, question]));
    const kinds = pool.rotation.map((id) => questionFormat(byId.get(id)));
    const top = largestShare(kinds);
    const formats = new Set(kinds).size;
    lines.push(`${topic.id} top ${top.kind} ${top.count}/${kinds.length}, ${formats} formats`);
    if (top.count / kinds.length > MAX_SHARE + 1e-9 && !CAP_EXEMPT[topic.id]) failures.push(`${topic.id}: ${top.count} of ${kinds.length} ${top.kind}`);
    if (formats < MIN_FORMATS && !FORMAT_COUNT_EXEMPT[topic.id]) failures.push(`${topic.id}: ${formats} formats`);
  }
  console.log(`SOLO_FORMAT_MIX_COVERAGE topics=${lines.length} ${lines.join(' | ')}`);
  assert.equal(lines.length, SOLO_TOPICS.length, 'the check saw every shipped topic');
  assert.deepEqual(failures, [], failures.join('\n'));
});

test('the exemptions stay honest: an exempt topic really misses its target, so a fixed one loses its pass', async () => {
  for (const [id, exempt] of [[CAP_EXEMPT, 'cap'], [FORMAT_COUNT_EXEMPT, 'formats']] as const) {
    for (const topicId of Object.keys(id)) {
      const pool = await loadSoloPool(SOLO_TOPICS.find((topic) => topic.id === topicId)!);
      const byId = new Map(pool.questions.map((question) => [question.id, question]));
      const kinds = pool.rotation.map((roundId) => questionFormat(byId.get(roundId)));
      const misses = exempt === 'cap'
        ? largestShare(kinds).count / kinds.length > MAX_SHARE + 1e-9
        : new Set(kinds).size < MIN_FORMATS;
      assert.ok(misses, `${topicId} meets the ${exempt} target now, so drop its exemption`);
    }
  }
});

test('every dealt round keeps the cap and the format count, a format to two in a row, and opens on two formats', async () => {
  const failures: string[] = [];
  let rounds = 0;
  for (const topic of SOLO_TOPICS) {
    const pool = await loadSoloPool(topic);
    const byId = new Map(pool.questions.map((question) => [question.id, question]));
    const history: string[][] = [];
    for (let play = 0; play < 8; play += 1) {
      const ids = dealTopicRound(pool, play, history);
      history.push(ids);
      const kinds = ids.map((id) => questionFormat(byId.get(id)));
      rounds += 1;
      const allowed = Math.max(MAX_RUN, shortestPossibleRun(kinds));
      if (longestRun(kinds) > allowed) failures.push(`${topic.id} play ${play}: run ${longestRun(kinds)} > ${allowed}: ${kinds.join(' ')}`);
      if (new Set(kinds).size > 1 && new Set(kinds.slice(0, 3)).size < 2) failures.push(`${topic.id} play ${play}: opening ${kinds.slice(0, 3).join(' ')}`);
      if (!FORMAT_COUNT_EXEMPT[topic.id] && longestRun(kinds) > MAX_RUN) failures.push(`${topic.id} play ${play}: ${kinds.join(' ')}`);
      if (!CAP_EXEMPT[topic.id] && largestShare(kinds).count / kinds.length > MAX_SHARE + 1e-9) failures.push(`${topic.id} play ${play}: ${largestShare(kinds).kind} over a third`);
      if (!FORMAT_COUNT_EXEMPT[topic.id] && new Set(kinds).size < MIN_FORMATS) failures.push(`${topic.id} play ${play}: ${new Set(kinds).size} formats`);
    }
  }
  console.log(`SOLO_FORMAT_RUN_COVERAGE topics=${SOLO_TOPICS.length} rounds=${rounds} failures=${failures.length}`);
  assert.equal(rounds, SOLO_TOPICS.length * 8, 'every topic dealt eight plays');
  assert.deepEqual(failures, [], failures.join('\n'));
});

test('every topic plays at least one interactive format: swipe, sort, match or slide', async () => {
  const INTERACTIVE = new Set(['swipe', 'sort', 'match', 'slide']);
  const missing: string[] = [];
  const seen = new Set<string>();
  for (const topic of SOLO_TOPICS) {
    const pool = await loadSoloPool(topic);
    const byId = new Map(pool.questions.map((question) => [question.id, question]));
    const formats = pool.rotation.map((id) => questionFormat(byId.get(id))).filter((format) => INTERACTIVE.has(format));
    formats.forEach((format) => seen.add(format));
    if (formats.length === 0) missing.push(topic.id);
  }
  console.log(`SOLO_INTERACTIVE_COVERAGE topics=${SOLO_TOPICS.length} formats=${[...seen].sort().join(',')}`);
  assert.deepEqual(missing, [], `topics with no interactive format: ${missing.join(', ')}`);
  assert.deepEqual([...seen].sort(), ['match', 'slide', 'sort', 'swipe'], 'all four interactive formats play somewhere');
});

test('the thinking formats play where they were written: Spot the mistake, Who’s due, Build the answer and Myth meter', async () => {
  const THINKING = ['spot', 'due', 'craft', 'meter'] as const;
  const counts: Record<string, number> = Object.fromEntries(THINKING.map((format) => [format, 0]));
  const where: Record<string, string[]> = Object.fromEntries(THINKING.map((format) => [format, []]));
  for (const topic of SOLO_TOPICS) {
    const pool = await loadSoloPool(topic);
    const byId = new Map(pool.questions.map((question) => [question.id, question]));
    for (const id of pool.rotation) {
      const format = questionFormat(byId.get(id));
      if ((THINKING as readonly string[]).includes(format)) {
        counts[format] = (counts[format] ?? 0) + 1;
        where[format]!.push(topic.id);
      }
    }
  }
  console.log(`SOLO_THINKING_COVERAGE ${THINKING.map((format) => `${format}=${counts[format]} [${where[format]!.join(',')}]`).join(' ')}`);
  assert.equal(counts.spot, 3, 'three Spot the mistake items');
  assert.equal(counts.due, 3, 'three Who’s due items');
  assert.equal(counts.craft, 3, 'three Build the answer items');
  assert.equal(counts.meter, 2, 'two Myth meter items, each a verified survey figure');
  assert.deepEqual([...where.spot!].sort(), ['at-the-counter', 'flu', 'what-to-say']);
  assert.deepEqual([...where.craft!].sort(), ['at-the-counter', 'flu', 'what-to-say']);
  assert.deepEqual([...where.due!].sort(), ['flu', 'shingles', 'tetanus']);
});

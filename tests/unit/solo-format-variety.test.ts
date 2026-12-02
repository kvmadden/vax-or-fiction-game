// Solo format variety (Kevin, 2026-11-12: "way too much of Vax or Fiction is just true or false again and again").
// A round with more than one kind never opens on three of one kind, and its longest run of one kind is as short as
// the kind counts allow. Fixtures prove the rule fires on input dealt in blocks. The real-topic checks run every
// shipped topic through solo-game.ts's own loadSoloPool and dealTopicRound, the path a Run round takes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { orderKindVariety, type SoloMeta } from '../../src/solo/dealer.ts';
import { dealTopicRound, loadSoloPool } from '../../src/solo/solo-game.ts';
import { SOLO_TOPICS } from '../../src/data/decks/topics/index.ts';
import { questionKind } from '../../src/engine/kinds.ts';
import type { Question, QuestionKind } from '../../src/data/types.ts';

function q(id: string, kind: QuestionKind): Question {
  return { id, kind, reveal: '' } as Question;
}

function longestRun(kinds: readonly string[]): number {
  let longest = 0;
  let run = 0;
  kinds.forEach((kind, index) => {
    run = index > 0 && kinds[index - 1] === kind ? run + 1 : 1;
    longest = Math.max(longest, run);
  });
  return longest;
}

/** The shortest longest run the counts allow once the first three must mix: the dominant kind fills the gaps the
 *  others leave, and its opening group holds at most two. */
function shortestPossibleRun(kinds: readonly string[]): number {
  const counts = new Map<string, number>();
  for (const kind of kinds) counts.set(kind, (counts.get(kind) ?? 0) + 1);
  const dominant = Math.max(...counts.values());
  const others = kinds.length - dominant;
  if (others === 0) return dominant;
  return Math.max(Math.ceil(dominant / (others + 1)), Math.ceil((dominant - 2) / others));
}

test('a round dealt in blocks plays at most two of a kind in a row when ten true or false share it with five others', () => {
  const questions = [
    ...Array.from({ length: 10 }, (_, index) => q(`tf-${index}`, 'binary')),
    q('est-1', 'estimate'), q('est-2', 'estimate'), q('myth-1', 'myth-among-three'), q('wp-1', 'which-patient'), q('wp-2', 'which-patient'),
  ];
  const kindById = new Map(questions.map((question) => [question.id, question.kind!]));
  const ordered = orderKindVariety(questions.map((question) => question.id), questions, new Map() as SoloMeta);
  const kinds = ordered.map((id) => kindById.get(id)!);
  assert.equal(new Set(ordered).size, 15, 'every question still plays once');
  assert.ok(longestRun(kinds) <= 2, `longest run ${longestRun(kinds)}: ${kinds.join(' ')}`);
  assert.ok(new Set(kinds.slice(0, 3)).size >= 2, `opening ${kinds.slice(0, 3).join(' ')}`);
});

test('a round with one other kind still opens on two kinds and spreads the rest', () => {
  const questions = [...Array.from({ length: 9 }, (_, index) => q(`tf-${index}`, 'binary')), q('order-1', 'order'), q('wp-1', 'which-patient')];
  const kindById = new Map(questions.map((question) => [question.id, question.kind!]));
  const kinds = orderKindVariety(questions.map((question) => question.id), questions, new Map() as SoloMeta).map((id) => kindById.get(id)!);
  assert.ok(new Set(kinds.slice(0, 3)).size >= 2, `opening ${kinds.join(' ')}`);
  assert.equal(longestRun(kinds), shortestPossibleRun(kinds), kinds.join(' '));
});

test('real topics: every mixed round opens on two kinds and runs no longer than its counts force', async () => {
  let rounds = 0;
  let mixedTopics = 0;
  const failures: string[] = [];
  for (const topic of SOLO_TOPICS) {
    const pool = await loadSoloPool(topic);
    const byId = new Map(pool.questions.map((question) => [question.id, question]));
    const history: string[][] = [];
    let mixed = false;
    for (let play = 0; play < 6; play += 1) {
      const ids = dealTopicRound(pool, play, history);
      history.push(ids);
      const kinds = ids.map((id) => questionKind(byId.get(id)));
      rounds += 1;
      if (new Set(kinds).size < 2) continue;
      mixed = true;
      if (new Set(kinds.slice(0, 3)).size < 2) failures.push(`${topic.id} play ${play}: opening ${kinds.slice(0, 3).join(' ')}`);
      if (longestRun(kinds) > shortestPossibleRun(kinds)) failures.push(`${topic.id} play ${play}: run ${longestRun(kinds)} > ${shortestPossibleRun(kinds)}`);
      if (topic.id === 'flu' && longestRun(kinds) > 2) failures.push(`flu play ${play}: ${kinds.join(' ')}`);
    }
    if (mixed) mixedTopics += 1;
  }
  console.log(`SOLO_FORMAT_VARIETY_COVERAGE topics=${SOLO_TOPICS.length} mixedTopics=${mixedTopics} rounds=${rounds} failures=${failures.length}`);
  assert.ok(mixedTopics >= 6, 'the check saw the mixed-kind topics');
  assert.deepEqual(failures, [], failures.join('\n'));
});

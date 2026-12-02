// Prints each solo topic's question formats (a swipe and a slide count apart from true or false and estimate): the bank's kind counts, and the order the first plays deal them in.
// Run: node --import tsx scripts/solo-format-mix.ts [plays]
import { dealTopicRound, loadSoloPool } from '../src/solo/solo-game.ts';
import { orderForClimb } from '../src/solo/pace/pace-recap.ts';
import { SOLO_TOPICS } from '../src/data/decks/topics/index.ts';
import { questionFormat } from '../src/engine/kinds.ts';

const SHORT: Record<string, string> = { binary: 'TF', 'myth-among-three': 'MY', estimate: 'EST', order: 'ORD', 'which-patient': 'WP', swipe: 'SWP', slide: 'SLD', sort: 'SRT', match: 'MAT', spot: 'SPT', due: 'DUE', craft: 'CRF', meter: 'MTR' };
const plays = Number(process.argv[2] ?? 1);

for (const topic of SOLO_TOPICS) {
  const pool = await loadSoloPool(topic);
  const byId = new Map(pool.questions.map((question) => [question.id, question]));
  const kindOf = (id: string) => SHORT[questionFormat(byId.get(id))] ?? '?';
  const counts: Record<string, number> = {};
  for (const id of pool.rotation) counts[kindOf(id)] = (counts[kindOf(id)] ?? 0) + 1;
  const sequenceCounts: Record<string, number> = {};
  for (const id of pool.sequence) sequenceCounts[kindOf(id)] = (sequenceCounts[kindOf(id)] ?? 0) + 1;
  console.log(`${topic.id}: round ${pool.rotation.length}, kinds ${JSON.stringify(counts)}, playable pool ${JSON.stringify(sequenceCounts)}`);
  const history: string[][] = [];
  for (let play = 0; play < plays; play += 1) {
    const ids = dealTopicRound(pool, play, history);
    history.push(ids);
    console.log(`  play ${play}: ${ids.map(kindOf).join(' ')}`);
  }
  const climb = dealTopicRound(pool, 0, [], (ids) => orderForClimb(ids, pool.questions, pool.meta));
  console.log(`  climb 0: ${climb.map(kindOf).join(' ')}`);
}

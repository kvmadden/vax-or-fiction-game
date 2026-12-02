// Pinned solo dealer orders, re-recorded on 2026-11-14 after #100 intentionally removed COVID questions outside The big picture.
// Only At the counter and What to say changed when their playable question pools changed; six plays per topic
// are recorded with earlier plays used as history. Independent review verified that the pre-#101 dealer
// (a23e14f^:src/solo/dealer.ts) and main's cached dealer produce byte-identical deals on this current pool.
// The kind-order search previously froze topic taps for 370-1250ms, so its cached implementation must preserve
// this baseline. Any future difference changes the questions players see and needs a deliberate re-record.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { SOLO_TOPICS } from '../../src/data/decks/topics';
import { dealTopicRound, loadSoloPool } from '../../src/solo/solo-game';

const golden = JSON.parse(readFileSync(new URL('./fixtures/solo-deal-order.golden.json', import.meta.url), 'utf8')) as Record<string, string[][]>;

test('every topic deals the same six plays it dealt before the dealer was made faster', async () => {
  let plays = 0;
  for (const topic of SOLO_TOPICS) {
    const pool = await loadSoloPool(topic);
    const history: string[][] = [];
    for (let play = 0; play < 6; play += 1) {
      const ids = dealTopicRound(pool, play, history);
      history.push(ids);
      assert.deepEqual(ids, golden[topic.id]?.[play], `${topic.id} play ${play + 1} deals a different order`);
      plays += 1;
    }
  }
  // A sweep that saw nothing would pass.
  assert.equal(plays, SOLO_TOPICS.length * 6);
  assert.ok(plays >= 60, `only ${plays} plays were checked`);
});

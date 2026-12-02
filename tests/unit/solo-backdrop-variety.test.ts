// Solo backdrop variety (Kevin, 2026-11-12: "make sure in solo mode we have a good variety of the line background design
// things ... Ideally never back to back", and 2026-11-13: the art stays with the topic at one size). Plays full rounds of every
// solo topic, several plays each, through the same dealer the page uses, and holds the backdrop plan to its rule: a round draws
// its own topic's family only, at one scale, a question and its reveal are one picture, no two questions in a row share a
// placement, and every rotation (a family's tiles, the placements) runs through all of its options before any repeats.
import assert from 'node:assert/strict';
import test from 'node:test';
import { SOLO_TOPICS } from '../../src/data/decks/topics';
import { dealTopicRound, loadSoloPool } from '../../src/solo/solo-game';
import { PATTERN_FAMILIES, type PatternFamilyId } from '../../src/looks/patterns/families';
import { familyForStatement } from '../../src/looks/patterns/topic-map';
import { PLACEMENTS, defaultBackdrop, planRound, plannedBackdrop, type Backdrop } from '../../src/looks/patterns/backdrop-plan';

const PLAYS = 4;

/** Every prefix of `sequence` uses each of `options` within one of every other: a full rotation before any repeat. */
function assertRotates(sequence: readonly string[], options: readonly string[], label: string): void {
  const uses = new Map(options.map((option) => [option, 0]));
  for (const [index, item] of sequence.entries()) {
    assert.ok(uses.has(item), `${label}: ${item} is one of the options`);
    uses.set(item, uses.get(item)! + 1);
    const counts = [...uses.values()];
    assert.ok(Math.max(...counts) - Math.min(...counts) <= 1, `${label}: by screen ${index + 1} one option repeated before another was used (${JSON.stringify(Object.fromEntries(uses))})`);
  }
}

async function rounds(): Promise<{ label: string; statements: string[] }[]> {
  const out: { label: string; statements: string[] }[] = [];
  for (const topic of SOLO_TOPICS) {
    const pool = await loadSoloPool(topic);
    const byId = new Map(pool.questions.map((question) => [question.id, question.statement]));
    const history: string[][] = [];
    for (let play = 0; play < PLAYS; play += 1) {
      const ids = dealTopicRound(pool, play, history);
      history.push(ids);
      out.push({ label: `${topic.id} play ${play + 1}`, statements: ids.map((id) => byId.get(id)!) });
    }
  }
  return out;
}

function screensOf(statements: readonly string[]): { question: number; family: PatternFamilyId; backdrop: Backdrop }[] {
  const plan = planRound(statements);
  return statements.flatMap((statement, question) => {
    const ask = plannedBackdrop(plan, statement, false);
    const reveal = plannedBackdrop(plan, statement, true);
    assert.ok(ask && reveal, `question ${question + 1} has a planned picture on its question and its reveal`);
    const family = familyForStatement(statement)!;
    return [{ question, family, backdrop: ask }, { question, family, backdrop: reveal }];
  });
}

test('every solo round: one family and one size, the reveal keeps its question, and no question repeats the placement before it', async () => {
  const all = await rounds();
  let screens = 0;
  let questions = 0;
  for (const { label, statements } of all) {
    const list = screensOf(statements);
    const asks = list.filter((_, index) => index % 2 === 0);
    // The round draws its own topic's art only: one family, and at one scale (every placement keeps the tile's own size).
    const drawn = new Set(list.map((screen) => screen.backdrop.family));
    assert.equal(drawn.size, 1, `${label}: draws one family, not ${[...drawn].join(', ')}`);
    assert.deepEqual([...new Set(list.map((screen) => screen.backdrop.placement.zoom))], [1], `${label}: one scale across the round`);
    assert.equal(new Set(list.map((screen) => screen.backdrop.tile.scale)).size, 1, `${label}: one tile scale across the round`);
    for (let i = 0; i < asks.length; i += 1) {
      // The reveal is its question's own picture, so the art holds still and never re-fades.
      assert.equal(list[2 * i + 1]!.backdrop.key, asks[i]!.backdrop.key, `${label}: question ${i + 1}'s reveal keeps its picture`);
      if (i > 0) assert.notEqual(asks[i]!.backdrop.placement.id, asks[i - 1]!.backdrop.placement.id, `${label}: question ${i + 1} repeats the placement of question ${i}`);
    }
    screens += list.length;
    questions += statements.length;
  }
  // A sweep that saw nothing would pass, so it must have played every topic in full.
  console.log(`solo backdrops: ${all.length} rounds of ${SOLO_TOPICS.length} topics, ${questions} questions, ${screens} screens, one family and one size each`);
  assert.equal(all.length, SOLO_TOPICS.length * PLAYS);
  assert.ok(SOLO_TOPICS.length >= 10 && questions >= 400, `only ${questions} questions were played`);
});

test('every solo round rotates through the whole inventory before any repeat: tiles and placements', async () => {
  for (const { label, statements } of await rounds()) {
    const list = screensOf(statements);
    const asks = list.filter((_, index) => index % 2 === 0);
    // Each tile takes every placement before it lands at any twice, so its motifs move to new spots.
    for (const file of new Set(asks.map((screen) => screen.backdrop.tile.file))) {
      assertRotates(asks.filter((screen) => screen.backdrop.tile.file === file).map((screen) => screen.backdrop.placement.id), PLACEMENTS.map((placement) => placement.id), `${label} ${file} placements`);
    }
    // And across the round the placements spread evenly: none is used more than twice as often as any other plus one.
    const placementUses = PLACEMENTS.map((placement) => asks.filter((screen) => screen.backdrop.placement.id === placement.id).length);
    assert.ok(Math.max(...placementUses) - Math.min(...placementUses) <= 2, `${label}: placements spread evenly (${placementUses.join(', ')})`);
    // The round's family's tiles rotate among the questions that show them.
    const family = asks[0]!.backdrop.family;
    const own = PATTERN_FAMILIES[family].tiles.map((tile) => tile.file);
    assertRotates(asks.map((ask) => ask.backdrop.tile.file), own, `${label} ${family} tiles`);
  }
});

test('a round is the same on every render, and a replay of the topic looks different', async () => {
  const all = await rounds();
  for (const { label, statements } of all) {
    assert.deepEqual(planRound([...statements]), planRound(statements), `${label}: the plan is stable for the same round`);
  }
  let differs = 0;
  for (let i = 0; i < all.length; i += PLAYS) {
    const first = screensOf(all[i]!.statements).map((screen) => screen.backdrop.key).join(',');
    const second = screensOf(all[i + 1]!.statements).map((screen) => screen.backdrop.key).join(',');
    if (first !== second) differs += 1;
  }
  assert.equal(differs, SOLO_TOPICS.length, 'every topic\'s second play shows a different sequence of pictures');
});

test('outside a solo round a question draws its family tile at the first placement, as the layer always has', async () => {
  const [{ statements }] = await rounds();
  const backdrop = defaultBackdrop(statements[0]);
  assert.ok(backdrop);
  assert.equal(backdrop.placement.id, 'p0');
  assert.deepEqual(PLACEMENTS[0], { id: 'p0', dx: 0, dy: 0, rotate: -4, zoom: 1, mirror: false }, 'the first placement is the old -4 degree layer');
  assert.equal(backdrop.tile.file, PATTERN_FAMILIES[backdrop.family].tiles[0]!.file);
  assert.equal(defaultBackdrop(null), null);
  for (const placement of PLACEMENTS) {
    assert.ok(placement.zoom >= 1, `${placement.id}: never smaller than the tile's measured scale, so contrast holds`);
    assert.ok(Math.abs(placement.rotate) <= 9, `${placement.id}: a turn the tile's overhang covers`);
  }
});

test('a family with more tiles rotates them and stops borrowing, so new art plugs in as one entry in families.ts', async () => {
  // Stand in for the art pass: the flu family gains two tiles. The planner reads the list, so nothing else changes.
  const flu = PATTERN_FAMILIES.flu as unknown as { tiles: { file: string; scale: number }[] };
  const original = flu.tiles;
  flu.tiles = [...original, { file: 'flu-b', scale: 1.1 }, { file: 'flu-c', scale: 1 }];
  try {
    const flu1 = (await rounds()).find((round) => round.label === 'flu play 1')!;
    const list = screensOf(flu1.statements);
    const asks = list.filter((_, index) => index % 2 === 0);
    const fluTiles = asks.filter((ask) => ask.family === 'flu').map((ask) => ask.backdrop.tile.file);
    assert.ok(fluTiles.length >= 8);
    assert.ok(fluTiles.every((file) => file.startsWith('flu')), `every flu question shows a flu tile, none borrowed (${fluTiles.join(', ')})`);
    assertRotates(fluTiles, ['flu', 'flu-b', 'flu-c'], 'flu with three tiles');
    for (let i = 1; i < asks.length; i += 1) assert.notEqual(asks[i]!.backdrop.tile.file, asks[i - 1]!.backdrop.tile.file);
    assert.deepEqual([...new Set(planRound(flu1.statements).tiles.map((tile) => tile.file))].filter((file) => file.startsWith('flu')).sort(), ['flu', 'flu-b', 'flu-c'], 'and the prefetch list carries all three');
  } finally {
    flu.tiles = original;
  }
});

test('a round whose questions come from several families keeps the round\'s own art, and a one-tile family keeps its tile', async () => {
  // The flu topic holds questions of the heart, what-to-say and egg families. They draw the flu tile, never their own.
  const flu = (await rounds()).find((round) => round.label === 'flu play 1')!;
  assert.ok(new Set(flu.statements.map((statement) => familyForStatement(statement))).size > 1, 'the flu round mixes families, so the sweep sees the case');
  const list = screensOf(flu.statements);
  assert.ok(list.every((screen) => screen.backdrop.tile.file === 'flu' && screen.backdrop.family === 'flu'), 'every flu screen draws the flu tile');
  for (let i = 2; i < list.length; i += 2) assert.notEqual(list[i]!.backdrop.key, list[i - 2]!.backdrop.key, `question ${i / 2 + 1} differs from the one before by its placement`);
});

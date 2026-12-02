// Anonymous room results (frontline readiness, 2026-11-13). A room's results are per-question counts only: how many
// answered, how many picked each choice, how many were right. These tests hold the client rows and the storage
// migration to that, so no nickname, device id, team, score or room code can ride into a stored row.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';

import { vaxOrFictionDeck } from '../../src/data/decks/vax-or-fiction';
import type { Question } from '../../src/data/types';
import { RESULT_FIELDS, buildRoomReport, buildRoomResults, questionResult } from '../../src/debrief/room-results';

const q = (id: string) => {
  const question = vaxOrFictionDeck.questions.find((entry) => entry.id === id);
  assert.ok(question, `deck has ${id}`);
  return { ...question, type: 'question' } as Question;
};

// A host store snapshot the way game-store.ts keeps it after settlement: per-question tallies next to a roster full of
// personal fields. Only the tallies may be read.
const NICKNAMES = ['Priya the Pharmacist', 'Ostrich42', 'Dana R'];
const DEVICE_IDS = ['dev_aaaaaaaaaaaaaaaaaaaaaaaa', 'dev_bbbbbbbbbbbbbbbbbbbbbbbb', 'dev_cccccccccccccccccccccccc'];
const hostSnapshot = () => ({
  run: [q('q3'), q('q16'), q('q33'), q('q15')],
  roomStats: {
    questions: {
      q3: { kind: 'binary', choices: { true: 2, false: 1 }, trueCount: 2, falseCount: 1, correctPct: 33, voters: { [DEVICE_IDS[0]]: { nickname: NICKNAMES[0] } } },
      q16: { kind: 'which-patient', choices: { a: 1, b: 2, zz: 9 }, correctPct: 67 },
      q33: { kind: 'estimate', choices: {}, correctPct: 0 },
      q15: { kind: 'order', choices: { 'a-b-c-d': 1, 'b-a-c-d': 2 } },
    },
    devices: Object.fromEntries(DEVICE_IDS.map((id, index) => [id, { nickname: NICKNAMES[index], team: 'NAVY', score: 300 }])),
  },
  seenDevices: Object.fromEntries(DEVICE_IDS.map((id, index) => [id, { nickname: NICKNAMES[index], score: 300 }])),
});

const personal = new RegExp([...NICKNAMES, ...DEVICE_IDS, 'nickname', 'device', 'team', 'score', 'NAVY'].map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'i');

test('room results are counts per question, read from the tallies only', () => {
  const { run, roomStats } = hostSnapshot();
  const results = buildRoomResults('vax-or-fiction', run, roomStats.questions as never);
  assert.deepEqual(results.map((result) => result.questionId), ['q3', 'q16', 'q15'], 'an unanswered question is left out, run order kept');
  for (const result of results) {
    assert.deepEqual(Object.keys(result).sort(), [...RESULT_FIELDS].sort(), `${result.questionId} carries only the aggregate fields`);
  }
  const [q3, q16, q15] = results;
  assert.deepEqual(q3, { deckId: 'vax-or-fiction', questionId: 'q3', kind: 'binary', answered: 3, right: 1, choices: { true: 2, false: 1 } });
  assert.equal(q16.answered, 3, 'an invalid token (zz) is dropped, never counted');
  assert.equal(q16.right, 2);
  assert.equal(q15.right, 1, 'an order is right only in the authored order');
  assert.doesNotMatch(JSON.stringify(results), personal, 'no personal field reaches a result');
});

test('the room report body carries per-question counts and nothing about a person', () => {
  const { run, roomStats } = hostSnapshot();
  const results = buildRoomResults('vax-or-fiction', run, roomStats.questions as never);
  const report = buildRoomReport('ROOM42', 'c'.repeat(32), results, () => 2);
  assert.deepEqual(Object.keys(report).sort(), ['credential', 'questions', 'roomId', 'version']);
  const rowKeys = ['answered', 'choices', 'deckId', 'kind', 'questionId', 'right', 'textVersion'];
  for (const row of report.questions) assert.deepEqual(Object.keys(row).sort(), rowKeys);
  assert.doesNotMatch(JSON.stringify(report.questions), personal);
  // A result object with an extra field (a future refactor passing a whole tally through) still yields a clean row.
  const polluted = { ...results[0], nickname: NICKNAMES[1], deviceId: DEVICE_IDS[1] } as unknown as (typeof results)[number];
  const cleaned = buildRoomReport('ROOM42', 'c'.repeat(32), [polluted]).questions[0];
  assert.deepEqual(Object.keys(cleaned).sort(), rowKeys);
  assert.doesNotMatch(JSON.stringify(cleaned), personal);
});

test('a zero-vote tally and junk counts produce no result', () => {
  assert.equal(questionResult('vax-or-fiction', q('q3'), { choices: { true: 0, false: -2, maybe: 4 } }), null);
  assert.equal(questionResult('vax-or-fiction', q('q3'), null), null);
});

// ---- storage ----------------------------------------------------------------------------------------------------

const MIGRATION_DIR = 'supabase/migrations';
const migrationFile = () => readdirSync(MIGRATION_DIR).find((name) => /_vof_room_question_results\.sql$/.test(name));
const sql = () => {
  const name = migrationFile();
  assert.ok(name, 'a room question results migration exists in supabase/migrations');
  return readFileSync(`${MIGRATION_DIR}/${name}`, 'utf8').replace(/--[^\n]*/g, '');
};

const ALLOWED_COLUMNS = ['report_id', 'month', 'surface', 'deck_id', 'question_id', 'text_version', 'kind', 'answered', 'right_count', 'choice_counts'];
const PERSONAL_COLUMN = /nick|name|device|ip|addr|network|room|team|score|user|email|session|credential|ticket|created_at|time|seen/i;

function tableColumns(source: string): string[] {
  const match = source.match(/create table public\.vof_question_reports\s*\(([\s\S]*?)\n\);/);
  assert.ok(match, 'the migration creates public.vof_question_reports');
  return match![1]
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !/^(check|primary key|unique|constraint|foreign key)\b/i.test(line))
    .map((line) => line.split(/\s+/)[0]);
}

test('the results table holds only aggregate columns, and none that names a person, a device or a room', () => {
  const columns = tableColumns(sql());
  assert.deepEqual(columns, ALLOWED_COLUMNS);
  for (const column of columns) {
    // month is a calendar month, not a time of day. Every other column is checked against the personal list.
    if (column === 'month') continue;
    assert.doesNotMatch(column, PERSONAL_COLUMN, `${column} looks like per-person data`);
  }
  const table = sql().match(/create table public\.vof_question_reports\s*\(([\s\S]*?)\n\);/)![1];
  assert.doesNotMatch(table, /references/i, 'the table never points at a room or a device');
  assert.match(table, /month = date_trunc\('month', month\)/, 'month is truncated to the month');
});

test('every insert into the results table names only the aggregate columns', () => {
  const inserts = [...sql().matchAll(/insert into public\.vof_question_reports\s*\(([^)]*)\)/g)];
  assert.ok(inserts.length >= 1, 'the report function inserts rows');
  for (const [, list] of inserts) {
    const columns = list.split(',').map((column) => column.trim());
    for (const column of columns) assert.ok(ALLOWED_COLUMNS.includes(column), `${column} is not an aggregate column`);
    assert.ok(!columns.includes('report_id'), 'report_id is drawn by the database, never sent');
  }
});

test('nobody reads the table directly: grants, row security and the admin-only read', () => {
  const source = sql();
  assert.match(source, /alter table public\.vof_question_reports enable row level security;/);
  assert.match(source, /revoke all on table public\.vof_question_reports from public, anon, authenticated;/);
  assert.doesNotMatch(source, /grant [^;]* on table public\.vof_question_reports/i, 'no table grant to any client role');
  assert.doesNotMatch(source, /create policy/i, 'no row policy opens a read');
  assert.match(source, /revoke all on function public\.vof_report_room_results\(jsonb\) from public, anon, authenticated;/);
  assert.match(source, /grant execute on function public\.vof_report_room_results\(jsonb\) to anon, authenticated;/);
  assert.match(source, /revoke all on function public\.vof_list_question_reports\(date, integer\) from public, anon, authenticated;/);
  assert.match(source, /grant execute on function public\.vof_list_question_reports\(date, integer\) to authenticated;/);
  const read = source.slice(source.indexOf('function public.vof_list_question_reports'));
  assert.match(read, /auth\.uid\(\) is distinct from v_admin_id/, 'the read checks the signed-in admin');
});

test('the report function checks the host, accepts one report per room and caps answers at the joined phones', () => {
  const source = sql();
  const fn = source.slice(source.indexOf('function public.vof_report_room_results'), source.indexOf('function public.vof_list_question_reports'));
  assert.match(fn, /security definer/);
  assert.match(fn, /set search_path = ''/);
  assert.match(fn, /host_credential_hash/, 'the host credential is checked');
  assert.match(fn, /results_reported_at is not null/, 'a second report for the same room is refused');
  assert.match(fn, /from vof_relay\.devices/, 'answers are capped by the phones the relay registered');
  assert.match(fn, /expires_at > /, 'an expired room cannot report');
  assert.match(source, /alter table vof_relay\.rooms add column if not exists results_reported_at timestamptz;/);
});

test('the migration has a rollback beside it', () => {
  const name = migrationFile();
  assert.ok(name);
  const rollback = `supabase/migrations-rollback/${name!.replace(/\.sql$/, '_rollback.sql')}`;
  assert.ok(existsSync(rollback), `${rollback} exists`);
  const text = readFileSync(rollback, 'utf8');
  assert.match(text, /drop table if exists public\.vof_question_reports/);
  assert.match(text, /drop column if exists results_reported_at/);
});

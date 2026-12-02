import { bankMetaFor } from '../data/bank';
import { buildRoomReport, buildRoomResults, type QuestionResult } from './room-results';

/**
 * The room half of tuning by play (docs/QUESTION-BANK-SPEC.md 8.9), DORMANT by default. When a phone-voting room
 * closes, the host may post the anonymous per-question counts to public.vof_report_room_results
 * (supabase/migrations/20261113160000_vof_room_question_results.sql).
 *
 * It stays off until VITE_ROOM_RESULTS_REPORTING is "true", because VOF-72 ties the start of collection to the Privacy
 * page change in spec 8.9, approved by the owner and shipped in the same release, and because the migration is not
 * applied to production. With the flag off this sends nothing and the debrief still works from the room in memory.
 */

type Env = Record<string, string | undefined>;

function buildEnv(): Env {
  return (import.meta as ImportMeta & { env?: Env }).env
    ?? (globalThis as unknown as { process?: { env?: Env } }).process?.env
    ?? {};
}

export function reportingEnabled(env: Env = buildEnv()): boolean {
  return env.VITE_ROOM_RESULTS_REPORTING === 'true'
    && Boolean(env.VITE_SUPABASE_URL)
    && Boolean(env.VITE_SUPABASE_PUBLISHABLE_KEY);
}

/** The host credential the live link already holds for this room. Never minted here: no credential, no report. */
function hostCredential(roomId: string): string | null {
  try {
    const value = sessionStorage.getItem(`vof-host-credential:${roomId}`);
    return value && /^[A-Za-z0-9_-]{24,128}$/.test(value) ? value : null;
  } catch {
    return null;
  }
}

/** Fire and forget. Resolves to whether the relay accepted the report. Never throws into the closing screen. */
export async function reportRoomResults(roomId: string, results: readonly QuestionResult[], env: Env = buildEnv()): Promise<boolean> {
  if (!reportingEnabled(env) || results.length === 0) return false;
  const credential = hostCredential(roomId);
  if (!credential) return false;
  const body = buildRoomReport(roomId, credential, results, (deckId, questionId) => bankMetaFor(deckId, questionId)?.textVersion ?? 1);
  const baseUrl = String(env.VITE_SUPABASE_URL).replace(/\/$/, '');
  const key = String(env.VITE_SUPABASE_PUBLISHABLE_KEY);
  try {
    const response = await fetch(`${baseUrl}/rest/v1/rpc/vof_report_room_results`, {
      method: 'POST',
      keepalive: true,
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_request: body }),
    });
    if (!response.ok) return false;
    const reply = await response.json().catch(() => null);
    return Boolean(reply && reply.ok === true);
  } catch {
    return false;
  }
}

/** The closing hook: build the anonymous rows from the host's own run and tallies, then report them if enabled. */
export function reportClosedRoom(
  roomId: string,
  deckId: string,
  run: Parameters<typeof buildRoomResults>[1],
  tallies: Parameters<typeof buildRoomResults>[2],
  env: Env = buildEnv(),
): Promise<boolean> {
  return reportRoomResults(roomId, buildRoomResults(deckId, run, tallies), env);
}

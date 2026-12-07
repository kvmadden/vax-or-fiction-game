/**
 * Sound effects on the Web Audio clock (2026-11-12). Each effect is fetched and decoded once, ahead of the first tap,
 * so a tap starts its sound on the next audio frame instead of waiting on a fresh <audio> element to load and decode.
 * Decoding runs on an OfflineAudioContext before any gesture (no AudioContext is opened early, so iOS's one-gesture
 * unlock is untouched), and the live context plays the decoded buffers once it exists. Anything not decoded yet falls
 * back to the old one-element path in audio-store.ts.
 *
 * Every start is tracked, so leaving a screen or hiding the page can stop what is still sounding, and the same effect
 * asked for twice inside one gesture plays once.
 */

export const SFX_BASE_PATH = '/assets/audio/vax-or-fiction/';

/** The effects solo play can fire. Preloaded when solo opens. */
export const SOLO_SFX_ROLES = ['ui-tap', 'reveal-a', 'reveal-b', 'transition-1', 'transition-2', 'myth-busted', 'streak-lift', 'answer-lock'] as const;

/** One action can reach playSfx from two handlers in the same gesture. Inside this window it still plays once. */
export const SFX_REPEAT_GUARD_MS = 80;

/** How quickly a stopped effect fades, so a cut never clicks. */
const SFX_STOP_FADE_S = 0.04;

const bytesByRole = new Map<string, Promise<ArrayBuffer | null>>();
const decodedByRole = new Map<string, AudioBuffer>();
const decodingByRole = new Map<string, Promise<AudioBuffer | null>>();
const lastStartByRole = new Map<string, number>();
interface ActiveSfx { role: string; source: AudioBufferSourceNode; gain: GainNode; ctx: BaseAudioContext }
const active = new Set<ActiveSfx>();
let offline: OfflineAudioContext | null | undefined;

export function sfxUrl(role: string, basePath = SFX_BASE_PATH): string {
  return `${basePath}${role}.mp3`;
}

function offlineContext(): OfflineAudioContext | null {
  if (offline !== undefined) return offline;
  try {
    const Offline = typeof window !== 'undefined'
      ? window.OfflineAudioContext || (window as typeof window & { webkitOfflineAudioContext?: typeof OfflineAudioContext }).webkitOfflineAudioContext
      : undefined;
    offline = Offline ? new Offline(1, 1, 44_100) : null;
  } catch {
    offline = null;
  }
  return offline;
}

function fetchBytes(role: string): Promise<ArrayBuffer | null> {
  let pending = bytesByRole.get(role);
  if (!pending) {
    pending = typeof fetch === 'function'
      ? fetch(sfxUrl(role)).then((response) => (response.ok ? response.arrayBuffer() : null)).catch(() => null)
      : Promise.resolve(null);
    bytesByRole.set(role, pending);
  }
  return pending;
}

function decode(role: string, ctx: BaseAudioContext | null): Promise<AudioBuffer | null> {
  const done = decodedByRole.get(role);
  if (done) return Promise.resolve(done);
  const underway = decodingByRole.get(role);
  if (underway) return underway;
  if (!ctx || typeof ctx.decodeAudioData !== 'function') return Promise.resolve(null);
  const pending = fetchBytes(role).then(async (bytes) => {
    if (!bytes) return null;
    // The bytes are decoded exactly once (decodeAudioData detaches them), so a failed decode drops them too and the
    // next request fetches afresh.
    const buffer = await ctx.decodeAudioData(bytes);
    decodedByRole.set(role, buffer);
    return buffer;
  }).catch(() => {
    bytesByRole.delete(role);
    return null;
  }).finally(() => {
    decodingByRole.delete(role);
  });
  decodingByRole.set(role, pending);
  return pending;
}

/** Fetch and decode these effects now, so their first play is instant. Safe to call any number of times. */
export function preloadSfx(roles: readonly string[], ctx: BaseAudioContext | null = null): Promise<void> {
  const decoder = ctx ?? offlineContext();
  return Promise.all(roles.map((role) => decode(role, decoder))).then(() => undefined);
}

export function sfxReady(role: string): boolean {
  return decodedByRole.has(role);
}

/** True when the same effect started inside the repeat guard, which means this ask is the same action again. */
export function sfxRepeats(role: string, now = typeof performance !== 'undefined' ? performance.now() : Date.now()): boolean {
  const last = lastStartByRole.get(role);
  return last !== undefined && now - last < SFX_REPEAT_GUARD_MS;
}

export function noteSfxStart(role: string, now = typeof performance !== 'undefined' ? performance.now() : Date.now()) {
  lastStartByRole.set(role, now);
}

/**
 * Plays a decoded effect through `destination` (the show's master stage, so mute reaches it). Returns false when the
 * effect is not decoded yet, so the caller can fall back.
 */
export function startSfx(ctx: AudioContext, destination: AudioNode, role: string, volume: number): boolean {
  const buffer = decodedByRole.get(role);
  if (!buffer) return false;
  let entry: ActiveSfx | undefined;
  try {
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.value = Math.min(1, Math.max(0, volume));
    source.connect(gain);
    gain.connect(destination);
    const started: ActiveSfx = { role, source, gain, ctx };
    entry = started;
    active.add(started);
    source.onended = () => {
      active.delete(started);
      try { source.disconnect(); gain.disconnect(); } catch { /* already gone */ }
    };
    source.start();
    return true;
  } catch {
    if (entry) {
      active.delete(entry);
      try { entry.source.disconnect(); entry.gain.disconnect(); } catch { /* already gone */ }
    }
    return false;
  }
}

/** Stops every effect still sounding (or every one but `keep`), with a short fade so nothing clicks. */
export function stopSfx(options: { keep?: readonly string[] } = {}) {
  for (const entry of [...active]) {
    if (options.keep?.includes(entry.role)) continue;
    active.delete(entry);
    try {
      const now = entry.ctx.currentTime;
      entry.gain.gain.cancelScheduledValues(now);
      entry.gain.gain.setValueAtTime(entry.gain.gain.value, now);
      entry.gain.gain.linearRampToValueAtTime(0, now + SFX_STOP_FADE_S);
      entry.source.stop(now + SFX_STOP_FADE_S + 0.01);
    } catch {
      try { entry.source.stop(); } catch { /* already stopped */ }
    }
  }
}

export function activeSfxRoles(): string[] {
  return [...active].map((entry) => entry.role);
}

/** Test seam: forget every fetch, decode and start. */
export function resetSfxForTests() {
  bytesByRole.clear();
  decodedByRole.clear();
  decodingByRole.clear();
  lastStartByRole.clear();
  active.clear();
  offline = undefined;
}

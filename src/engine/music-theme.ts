import { useEffect } from 'react';
import { BED_FADE_MS, type AudioManifest, useAudioStore } from './audio-store';
import { soundtrack } from './music-warm';

/**
 * The soundtrack the show's beds play from (2026-11-12). Today there is one, music-warm.ts's `soundtrack`. A theme with
 * music of its own (the theme picker on feat/vof-theme-picker-20261112) hands its manifest to setThemeSoundtrack, or
 * mounts useThemeSoundtrack, and the bed that is playing crossfades to the same role in the new soundtrack with no gap.
 * A theme's manifest only needs the roles it changes. The rest fall back to the default soundtrack.
 */
let active: AudioManifest = soundtrack;

export function currentSoundtrack(): AudioManifest {
  return active;
}

export function setThemeSoundtrack(manifest: AudioManifest | null): void {
  const next = manifest ? { ...soundtrack, ...manifest } : soundtrack;
  if (next === active) return;
  const previous = active;
  active = next;
  const audio = useAudioStore.getState();
  const role = audio.role;
  if (!role || (audio.status !== 'playing' && audio.status !== 'fading')) return;
  const before = previous[role] as { path?: string } | undefined;
  const after = next[role] as { path?: string; loop?: boolean } | undefined;
  if (!after || before?.path === after.path) return;
  void audio.transitionMusic(role, next, { loop: after.loop ?? true, fadeDurationMs: BED_FADE_MS, force: true });
}

/** Mount with a theme's soundtrack (or null for the default). Unmounting goes back to the default. */
export function useThemeSoundtrack(manifest: AudioManifest | null): void {
  useEffect(() => {
    setThemeSoundtrack(manifest);
    return () => setThemeSoundtrack(null);
  }, [manifest]);
}

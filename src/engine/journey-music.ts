import { BED_FADE_MS, useAudioStore } from './audio-store';
import { currentSoundtrack } from './music-theme';
import { handOffLandingMusic, keepLandingMusicThroughUnmount, landingMusicAudible, startLandingMusic } from './landing-music';

/**
 * Music across the in-page journey (Kevin, 2026-11-12: "Is the music carrying throughout too?"). The landing, solo and
 * the site pages are one page now (journey-nav.ts), so a move between them hands the music over instead of cutting it:
 *
 * - into solo: a landing track that was playing fades out under solo's topic bed, and solo plays with sound on for
 *   the rest of this visit (not saved, so a hosted Teams show on this device still starts quiet). With the landing
 *   track off, solo follows its own sound switch.
 * - back to the landing: solo's bed fades out under the landing track.
 * - to About or another site page: whatever plays keeps playing.
 *
 * Both engines fade on their own levels, so every hand-over is a crossfade.
 */
export type JourneyPage = 'landing' | 'solo' | 'site';

export const SOLO_OPENING_BED = 'menu-soft';

function showBedPlaying(): boolean {
  const { role, status, muted } = useAudioStore.getState();
  return !muted && Boolean(role) && (status === 'playing' || status === 'fading');
}

export function handJourneyMusic(from: JourneyPage, to: JourneyPage): void {
  if (from === to) return;
  const audio = useAudioStore.getState();
  if (to === 'solo') {
    if (handOffLandingMusic(BED_FADE_MS)) audio.setMuted(false, { persist: false });
    if (!useAudioStore.getState().muted) {
      audio.unlock();
      void audio.transitionMusic(SOLO_OPENING_BED, currentSoundtrack(), { loop: true, fadeDurationMs: BED_FADE_MS });
    }
    return;
  }
  if (to === 'landing') {
    if (showBedPlaying()) {
      startLandingMusic();
      audio.releaseMusic(BED_FADE_MS);
    }
    return;
  }
  // A site page: the landing track plays on through the entry screen's unmount, and a solo bed was never stopped.
  if (from === 'landing' && landingMusicAudible()) keepLandingMusicThroughUnmount();
}

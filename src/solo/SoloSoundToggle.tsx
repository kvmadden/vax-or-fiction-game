import React from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { useAudioStore } from '../engine/audio-store';
import { tapUi } from '../engine/audio-cues';

/**
 * Solo's sound switch (2026-11-12). Solo had no way to turn the show's music and effects on or off from a phone, so a
 * player heard whatever an earlier host session left saved. This is the same preference the host's M key and HUD use
 * (vrc_audio_muted), so it holds on every solo screen, after a reload and in a hosted game on this device. Turning
 * sound on is itself the unlocking gesture, and the confirming tap is the first sound heard.
 */
export const SoloSoundToggle: React.FC<{ className?: string }> = ({ className = '' }) => {
  const muted = useAudioStore((state) => state.muted);
  const toggle = () => {
    useAudioStore.getState().toggleMute();
    tapUi();
  };
  return <button type="button" className={`solo-sound-toggle ${className}`.trim()} data-action="solo-sound" data-muted={muted ? 'true' : 'false'}
    aria-pressed={!muted} aria-label="Sound" title={muted ? 'Sound off' : 'Sound on'} onClick={toggle}>
    {muted ? <VolumeX size={20} aria-hidden="true" /> : <Volume2 size={20} aria-hidden="true" />}
  </button>;
};

export default SoloSoundToggle;

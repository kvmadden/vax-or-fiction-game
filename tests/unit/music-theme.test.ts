import assert from 'node:assert/strict';
import test, { afterEach, beforeEach } from 'node:test';
import {
  BED_FADE_MS,
  useAudioStore,
  type AudioManifest,
  type MusicTransitionOptions,
} from '../../src/engine/audio-store';
import { currentSoundtrack, setThemeSoundtrack } from '../../src/engine/music-theme';
import { soundtrack } from '../../src/engine/music-warm';

interface TransitionCall {
  role: string;
  manifest: AudioManifest;
  options: MusicTransitionOptions | undefined;
}

const originalTransition = useAudioStore.getState().transitionMusic;
let calls: TransitionCall[] = [];

function restoreTheme() {
  useAudioStore.setState({
    role: null,
    status: 'idle',
    transitionMusic: originalTransition,
  });
  setThemeSoundtrack(null);
}

function watchTransitions() {
  calls = [];
  useAudioStore.setState({
    transitionMusic: async (role: string, manifest: AudioManifest, options?: MusicTransitionOptions) => {
      calls.push({ role, manifest, options });
    },
  });
}

beforeEach(() => {
  restoreTheme();
  watchTransitions();
});

afterEach(() => {
  restoreTheme();
});

test('the active soundtrack starts as the default, and a partial theme replaces only the roles it names', () => {
  assert.equal(currentSoundtrack(), soundtrack);

  setThemeSoundtrack({
    walkin: { path: '/theme/walkin.mp3', loop: false, sha256: 'abc' },
  });

  const themed = currentSoundtrack();
  assert.notEqual(themed, soundtrack);
  assert.deepEqual(themed.walkin, { path: '/theme/walkin.mp3', loop: false, sha256: 'abc' });
  assert.equal(themed.deliberate, soundtrack.deliberate);
  assert.equal(themed.closing, soundtrack.closing);
  assert.deepEqual(calls, [], 'an idle room does not crossfade');
});

test('clearing the theme restores the default soundtrack object', () => {
  setThemeSoundtrack({ deliberate: { path: '/theme/deliberate.mp3', loop: true } });
  assert.notEqual(currentSoundtrack(), soundtrack);
  setThemeSoundtrack(null);
  assert.equal(currentSoundtrack(), soundtrack);

  watchTransitions();
  useAudioStore.setState({ role: 'walkin', status: 'playing' });
  setThemeSoundtrack(null);
  assert.deepEqual(calls, [], 'null while the default is already active does nothing');
});

test('a playing bed crossfades only when its own path changes', () => {
  useAudioStore.setState({ role: 'walkin', status: 'playing' });
  setThemeSoundtrack({
    deliberate: { path: '/theme/deliberate.mp3', loop: true },
  });
  assert.equal((currentSoundtrack().deliberate as { path: string }).path, '/theme/deliberate.mp3');
  assert.deepEqual(calls, [], 'the bed that is playing still points at the same file');

  setThemeSoundtrack({
    walkin: { path: '/theme/walkin.mp3' },
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.role, 'walkin');
  assert.equal(calls[0]?.manifest, currentSoundtrack());
  assert.deepEqual(calls[0]?.options, {
    loop: true,
    fadeDurationMs: BED_FADE_MS,
    force: true,
  });

  calls = [];
  setThemeSoundtrack({
    walkin: { path: '/theme/walkin-once.mp3', loop: false },
  });
  assert.deepEqual(calls[0]?.options, {
    loop: false,
    fadeDurationMs: BED_FADE_MS,
    force: true,
  });
});

test('fading counts as playing, and a paused, errored, or role-less room does not crossfade', () => {
  useAudioStore.setState({ role: 'walkin', status: 'fading' });
  setThemeSoundtrack({ walkin: { path: '/theme/walkin.mp3', loop: true } });
  assert.equal(calls.length, 1);

  calls = [];
  for (const status of ['paused', 'error', 'idle'] as const) {
    useAudioStore.setState({ role: 'walkin', status });
    setThemeSoundtrack({ walkin: { path: `/theme/${status}.mp3`, loop: true } });
    assert.equal(calls.length, 0, status);
  }

  useAudioStore.setState({ role: null, status: 'playing' });
  setThemeSoundtrack({ walkin: { path: '/theme/again.mp3', loop: true } });
  assert.deepEqual(calls, []);

  useAudioStore.setState({ role: '', status: 'playing' });
  setThemeSoundtrack({ walkin: { path: '/theme/empty-role.mp3', loop: true } });
  assert.deepEqual(calls, []);
});

test('dropping back to the default while a themed bed is playing crossfades to the original file', () => {
  setThemeSoundtrack({ countdown: { path: '/theme/countdown.mp3', loop: true } });
  useAudioStore.setState({ role: 'countdown', status: 'playing' });
  setThemeSoundtrack(null);

  assert.equal(currentSoundtrack(), soundtrack);
  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.role, 'countdown');
  assert.equal(calls[0]?.manifest, soundtrack);
  assert.equal(calls[0]?.options?.force, true);
  assert.equal(calls[0]?.options?.loop, false, 'the default countdown bed does not loop');
});

test('an empty overlay keeps every default path and does not restart the bed that is already playing', () => {
  useAudioStore.setState({ role: 'closing', status: 'playing' });
  setThemeSoundtrack({});
  assert.notEqual(currentSoundtrack(), soundtrack);
  assert.equal((currentSoundtrack().closing as { path: string }).path, (soundtrack.closing as { path: string }).path);
  assert.deepEqual(calls, []);
});

import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';
import {
  SFX_REPEAT_GUARD_MS,
  activeSfxRoles,
  noteSfxStart,
  preloadSfx,
  resetSfxForTests,
  sfxReady,
  sfxRepeats,
  sfxUrl,
  startSfx,
  stopSfx,
} from '../../src/engine/sfx-engine';

interface FakeSource {
  buffer: unknown;
  onended: (() => void) | null;
  started: boolean;
  stopCalls: number[];
  connect: (node: unknown) => void;
  disconnect: () => void;
  start: () => void;
  stop: (when?: number) => void;
}

interface FakeGain {
  value: number;
  ramps: number[];
  cancelScheduledValues: (now: number) => void;
  setValueAtTime: (value: number, now: number) => void;
  linearRampToValueAtTime: (value: number, now: number) => void;
}

interface FetchResult {
  ok: boolean;
  bytes?: ArrayBuffer;
  throw?: boolean;
}

let restoreFetch = (): void => {};

afterEach(() => {
  restoreFetch();
  restoreFetch = () => {};
  resetSfxForTests();
});

function stubFetch(handler: (url: string) => FetchResult | Promise<FetchResult>) {
  const calls: string[] = [];
  const prior = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    calls.push(url);
    const result = await handler(url);
    if (result.throw) throw new Error('network down');
    return {
      ok: result.ok,
      arrayBuffer: async () => result.bytes ?? new ArrayBuffer(4),
    };
  }) as typeof fetch;
  restoreFetch = () => {
    globalThis.fetch = prior;
  };
  return calls;
}

function makeGraph(decode?: (bytes: ArrayBuffer) => unknown) {
  const sources: FakeSource[] = [];
  const gains: FakeGain[] = [];
  const ctx = {
    currentTime: 2,
    decodeAudioData: async (bytes: ArrayBuffer) => {
      if (decode) return decode(bytes);
      return { duration: bytes.byteLength };
    },
    createBufferSource: () => {
      const source: FakeSource = {
        buffer: null,
        onended: null,
        started: false,
        stopCalls: [],
        connect() {},
        disconnect() {},
        start() {
          source.started = true;
        },
        stop(when?: number) {
          source.stopCalls.push(when ?? ctx.currentTime);
        },
      };
      sources.push(source);
      return source;
    },
    createGain: () => {
      const gain: FakeGain = {
        value: 1,
        ramps: [],
        cancelScheduledValues() {},
        setValueAtTime(value: number) {
          gain.value = value;
        },
        linearRampToValueAtTime(value: number) {
          gain.ramps.push(value);
        },
      };
      gains.push(gain);
      return { gain, connect() {}, disconnect() {} };
    },
  };
  return { ctx, sources, gains };
}

test('sfxUrl joins the role onto the base path', () => {
  assert.equal(sfxUrl('ui-tap'), '/assets/audio/vax-or-fiction/ui-tap.mp3');
  assert.equal(sfxUrl('reveal-a', '/custom/'), '/custom/reveal-a.mp3');
  assert.equal(sfxUrl(''), '/assets/audio/vax-or-fiction/.mp3');
});

test('the repeat guard is per role and closes at the guard window', () => {
  const start = 1_000;
  assert.equal(sfxRepeats('ui-tap', start), false, 'a role that has never started is not a repeat');
  noteSfxStart('ui-tap', start);
  assert.equal(sfxRepeats('ui-tap', start), true);
  assert.equal(sfxRepeats('ui-tap', start + SFX_REPEAT_GUARD_MS - 1), true);
  assert.equal(sfxRepeats('ui-tap', start + SFX_REPEAT_GUARD_MS), false, 'the window is exclusive at the far end');
  assert.equal(sfxRepeats('reveal-a', start), false, 'another role keeps its own clock');

  noteSfxStart('ui-tap', start + 500);
  assert.equal(sfxRepeats('ui-tap', start + 500), true);
  assert.equal(sfxRepeats('ui-tap', start + 500 + SFX_REPEAT_GUARD_MS), false);

  resetSfxForTests();
  assert.equal(sfxRepeats('ui-tap', start + 500), false);
});

test('preload without a decoder resolves and leaves the effect unready', async () => {
  const calls = stubFetch(() => {
    throw new Error('fetch should not run without a decoder');
  });
  await preloadSfx(['ui-tap']);
  assert.equal(sfxReady('ui-tap'), false);
  assert.deepEqual(calls, []);
  await preloadSfx([]);
});

test('a ready effect is decoded once, and a failed fetch stays cached', async () => {
  const calls = stubFetch((url) => ({ ok: url.endsWith('ui-tap.mp3'), bytes: new ArrayBuffer(8) }));
  const { ctx } = makeGraph();
  await preloadSfx(['ui-tap', 'missing'], ctx as never);
  assert.deepEqual(calls, [sfxUrl('ui-tap'), sfxUrl('missing')]);
  assert.equal(sfxReady('ui-tap'), true);
  assert.equal(sfxReady('missing'), false);

  await preloadSfx(['ui-tap', 'missing'], ctx as never);
  assert.equal(calls.length, 2, 'a decoded effect and a not-ok response are both remembered');
});

test('two preloads of one role share a single fetch', async () => {
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const calls = stubFetch(async () => {
    await gate;
    return { ok: true, bytes: new ArrayBuffer(4) };
  });
  const { ctx } = makeGraph();
  const pending = Promise.all([
    preloadSfx(['ui-tap'], ctx as never),
    preloadSfx(['ui-tap'], ctx as never),
  ]);
  assert.equal(calls.length, 1);
  release();
  await pending;
  assert.equal(calls.length, 1);
  assert.equal(sfxReady('ui-tap'), true);
});

test('a thrown fetch is remembered as missing, and a failed decode is fetched again', async () => {
  const networkCalls = stubFetch(() => ({ ok: true, throw: true }));
  const networkGraph = makeGraph();
  await preloadSfx(['ui-tap'], networkGraph.ctx as never);
  await preloadSfx(['ui-tap'], networkGraph.ctx as never);
  assert.equal(networkCalls.length, 1);
  assert.equal(sfxReady('ui-tap'), false);
  restoreFetch();
  resetSfxForTests();

  let decodes = 0;
  const retryCalls = stubFetch(() => ({ ok: true, bytes: new ArrayBuffer(8) }));
  const retryGraph = makeGraph(() => {
    decodes += 1;
    if (decodes === 1) throw new Error('detached');
    return { duration: 1 };
  });
  await preloadSfx(['ui-tap'], retryGraph.ctx as never);
  assert.equal(sfxReady('ui-tap'), false);
  assert.equal(retryCalls.length, 1);
  await preloadSfx(['ui-tap'], retryGraph.ctx as never);
  assert.equal(sfxReady('ui-tap'), true);
  assert.equal(retryCalls.length, 2);
  assert.equal(decodes, 2);
});

test('startSfx clamps the volume, refuses an effect that is not decoded, and drops it when it ends', async () => {
  const { ctx, sources, gains } = makeGraph();
  const destination = {};
  assert.equal(startSfx(ctx as never, destination as never, 'ui-tap', 1), false);
  assert.deepEqual(activeSfxRoles(), []);

  stubFetch(() => ({ ok: true, bytes: new ArrayBuffer(8) }));
  await preloadSfx(['ui-tap'], ctx as never);

  assert.equal(startSfx(ctx as never, destination as never, 'ui-tap', 0.25), true);
  assert.equal(gains[0]?.value, 0.25);
  assert.equal(sources[0]?.started, true);
  assert.equal(startSfx(ctx as never, destination as never, 'ui-tap', -3), true);
  assert.equal(gains[1]?.value, 0);
  assert.equal(startSfx(ctx as never, destination as never, 'ui-tap', 4), true);
  assert.equal(gains[2]?.value, 1);
  assert.equal(startSfx(ctx as never, destination as never, 'ui-tap', 0), true);
  assert.equal(gains[3]?.value, 0);
  assert.deepEqual(activeSfxRoles(), ['ui-tap', 'ui-tap', 'ui-tap', 'ui-tap']);

  sources[0]?.onended?.();
  assert.deepEqual(activeSfxRoles(), ['ui-tap', 'ui-tap', 'ui-tap']);

  ctx.createBufferSource = () => {
    throw new Error('no audio node');
  };
  assert.equal(startSfx(ctx as never, destination as never, 'ui-tap', 1), false);
  assert.equal(activeSfxRoles().length, 3);
});

test('a start that throws does not stay in the active set', async () => {
  const { ctx, sources } = makeGraph();
  stubFetch(() => ({ ok: true, bytes: new ArrayBuffer(8) }));
  await preloadSfx(['ui-tap', 'reveal-a'], ctx as never);
  const destination = {};

  assert.equal(startSfx(ctx as never, destination as never, 'reveal-a', 1), true);
  assert.deepEqual(activeSfxRoles(), ['reveal-a']);

  const realCreate = ctx.createBufferSource;
  ctx.createBufferSource = () => {
    const source = realCreate();
    source.start = () => {
      throw new Error('start failed');
    };
    return source;
  };

  assert.equal(startSfx(ctx as never, destination as never, 'ui-tap', 1), false);
  assert.deepEqual(activeSfxRoles(), ['reveal-a'], 'a thrown start is not left sounding beside the one that did start');
  assert.equal(sources.at(-1)?.started, false);

  stopSfx();
  assert.deepEqual(activeSfxRoles(), []);
  assert.deepEqual(sources[0]?.stopCalls, [ctx.currentTime + 0.05]);
  assert.deepEqual(sources.at(-1)?.stopCalls, [], 'stopSfx does not treat the failed start as sounding');
});

test('stopSfx on an empty set does nothing', () => {
  stopSfx();
  stopSfx({ keep: [] });
  stopSfx({ keep: ['ui-tap'] });
  assert.deepEqual(activeSfxRoles(), []);
});

test('stopSfx fades out every effect except the ones named in keep', async () => {
  const { ctx, sources, gains } = makeGraph();
  stubFetch(() => ({ ok: true, bytes: new ArrayBuffer(4) }));
  await preloadSfx(['ui-tap', 'reveal-a'], ctx as never);
  const destination = {};
  assert.equal(startSfx(ctx as never, destination as never, 'ui-tap', 0.5), true);
  assert.equal(startSfx(ctx as never, destination as never, 'reveal-a', 0.5), true);

  stopSfx({ keep: ['ui-tap'] });
  assert.deepEqual(activeSfxRoles(), ['ui-tap']);
  assert.deepEqual(sources[0]?.stopCalls, []);
  assert.deepEqual(sources[1]?.stopCalls, [ctx.currentTime + 0.05]);
  assert.deepEqual(gains[1]?.ramps, [0]);

  const shaky = makeGraph();
  await preloadSfx(['myth-busted'], shaky.ctx as never);
  assert.equal(startSfx(shaky.ctx as never, destination as never, 'myth-busted', 1), true);
  const source = shaky.sources[0]!;
  let stops = 0;
  source.stop = (when?: number) => {
    stops += 1;
    source.stopCalls.push(when ?? shaky.ctx.currentTime);
    if (stops === 1) throw new Error('ramp failed');
  };
  stopSfx({ keep: ['ui-tap'] });
  assert.equal(stops, 2, 'a throw from the faded stop still falls back to an immediate stop');
  assert.deepEqual(activeSfxRoles(), ['ui-tap']);
  assert.equal(source.stopCalls[1], shaky.ctx.currentTime);
});

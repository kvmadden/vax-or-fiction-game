// Solo audio follows the player (2026-11-12, Kevin: "I hope the music and sound effects follow along as you navigate
// better and work as intended"). The page's audio is instrumented before any app code runs: every fetch of an effect,
// every decode, every buffer start and stop, every media element play and pause, and the context's suspend and resume
// are written to one log. A scripted solo round then checks the sequence: the first tap's effect was decoded before
// the tap and plays on the audio clock, each action plays its effect exactly once, nothing from a reveal sounds on
// after moving on or leaving, the bed fades out on the topics, a hidden page suspends and a returning one resumes, and
// mute holds across screens and a reload. Run under `node --import tsx`.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import test from 'node:test';
import { chromium } from 'playwright';
import { wrapBrowserAgainstViteAutoReload } from './render-harness.mjs';
import { answerKey } from './solo-answer-key.mjs';
import { answerFormat, currentFormat } from './solo-format-answer.mjs';

const BASE_URL = process.env.VOF_BASE_URL?.replace(/\/$/, '') || null;

async function startVite() {
  const probe = net.createServer();
  await new Promise((resolve) => probe.listen(0, '127.0.0.1', resolve));
  const port = probe.address().port;
  await new Promise((resolve) => probe.close(resolve));
  const child = spawn(path.resolve('node_modules/.bin/vite'), ['--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: process.cwd(), stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '';
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`Vite did not start: ${output}`)), 20_000);
      const inspect = (chunk) => { output += chunk.toString(); if (output.includes(`127.0.0.1:${port}`)) { clearTimeout(timer); resolve(); } };
      child.stdout.on('data', inspect); child.stderr.on('data', inspect);
      child.once('exit', (code) => { clearTimeout(timer); reject(new Error(`Vite exited ${code}: ${output}`)); });
    });
  } catch (error) {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM');
    throw error;
  }
  return { child, origin: `http://127.0.0.1:${port}` };
}

/** Runs in the page before the app: wraps the real audio APIs so every call lands in window.__audioLog. */
function instrumentAudio() {
  const log = [];
  Object.defineProperty(window, '__audioLog', { value: log });
  const now = () => Math.round(performance.now());
  const roleOf = (url) => (/\/([a-z0-9-]+)\.mp3/i.exec(String(url)) ?? [])[1] ?? String(url);
  const bytesRole = new WeakMap();
  const bufferRole = new WeakMap();
  const nativeFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const response = await nativeFetch(input, init);
    const url = typeof input === 'string' ? input : input.url;
    if (/\.mp3(\?|$)/.test(url)) {
      const read = response.arrayBuffer.bind(response);
      response.arrayBuffer = async () => { const bytes = await read(); bytesRole.set(bytes, roleOf(url)); return bytes; };
    }
    return response;
  };
  const nativeDecode = BaseAudioContext.prototype.decodeAudioData;
  BaseAudioContext.prototype.decodeAudioData = function decode(bytes, ...rest) {
    const role = bytesRole.get(bytes);
    return nativeDecode.call(this, bytes, ...rest).then((buffer) => {
      if (role) { bufferRole.set(buffer, role); log.push({ t: now(), type: 'decoded', role }); }
      return buffer;
    });
  };
  const nativeStart = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function start(...args) {
    const role = this.buffer ? bufferRole.get(this.buffer) : undefined;
    if (role) log.push({ t: now(), type: 'sfx', role });
    return nativeStart.apply(this, args);
  };
  const nativeStop = AudioBufferSourceNode.prototype.stop;
  AudioBufferSourceNode.prototype.stop = function stop(...args) {
    const role = this.buffer ? bufferRole.get(this.buffer) : undefined;
    if (role) log.push({ t: now(), type: 'sfx-stop', role });
    return nativeStop.apply(this, args);
  };
  const playing = new Set();
  Object.defineProperty(window, '__audioPlaying', { value: () => [...playing].filter((element) => !element.paused && element.volume > 0).map((element) => roleOf(element.currentSrc || element.src)) });
  const nativePlay = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function play() {
    playing.add(this);
    log.push({ t: now(), type: 'element-play', role: roleOf(this.currentSrc || this.src) });
    return nativePlay.call(this);
  };
  const nativePause = HTMLMediaElement.prototype.pause;
  HTMLMediaElement.prototype.pause = function pause() {
    log.push({ t: now(), type: 'element-pause', role: roleOf(this.currentSrc || this.src) });
    return nativePause.call(this);
  };
  for (const method of ['suspend', 'resume']) {
    const native = AudioContext.prototype[method];
    AudioContext.prototype[method] = function wrapped(...args) {
      log.push({ t: now(), type: `ctx-${method}`, state: this.state });
      return native.apply(this, args);
    };
  }
  Object.defineProperty(window, '__audioMark', { value: (label) => log.push({ t: now(), type: 'mark', label }) });
}

/** The log entries after the latest mark with this label. */
async function since(page, label) {
  return page.evaluate((wanted) => {
    const log = window.__audioLog;
    let at = -1;
    log.forEach((entry, index) => { if (entry.type === 'mark' && entry.label === wanted) at = index; });
    return log.slice(at + 1);
  }, label);
}

const mark = (page, label) => page.evaluate((text) => window.__audioMark(text), label);
const effects = (entries, role) => entries.filter((entry) => (entry.type === 'sfx' || (entry.type === 'element-play' && entry.role === role)) && entry.role === role).length;
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test('solo audio plays each effect once, follows navigation, pauses with the page and keeps mute', { timeout: 180_000 }, async () => {
  const { child, origin } = BASE_URL ? { child: null, origin: BASE_URL } : await startVite();
  const browser = wrapBrowserAgainstViteAutoReload(await chromium.launch({ headless: true }));
  const key = await answerKey();
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await context.addInitScript(instrumentAudio);
    // Sound on, as a player who switched it on earlier would have it.
    await context.addInitScript(() => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('vrc_audio_muted', 'false'); sessionStorage.setItem('seeded', '1'); } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    await page.goto(`${origin}/play`, { waitUntil: 'load' });
    await page.locator('[data-role="solo-topics"]').waitFor();
    // Effects are decoded ahead of any tap.
    await page.waitForFunction(() => window.__audioLog.some((entry) => entry.type === 'decoded' && entry.role === 'ui-tap'), null, { timeout: 15_000 });
    assert.equal(await page.locator('[data-action="solo-sound"]').getAttribute('data-muted'), 'false', 'the topics show the sound switch, on');

    // The first tap: its effect plays once, on the audio clock (a decoded buffer), not a cold element.
    await mark(page, 'open topic');
    await page.locator('[data-topic="flu"]').click();
    await page.locator('[data-role="phone-vote-container"]').waitFor();
    // The sound switch is in the header, so it is on the question screen too (2026-11-13), one of it and 44px or more.
    assert.equal(await page.locator('[data-role="solo-header"] [data-action="solo-sound"]').count(), 1, 'a question screen has the sound switch in its header');
    assert.equal(await page.locator('[data-action="solo-sound"]').count(), 1, 'and only one');
    const soundBox = await page.locator('[data-action="solo-sound"]').boundingBox();
    assert.ok(soundBox && soundBox.width >= 44 && soundBox.height >= 44, `the sound switch is 44px or more, saw ${JSON.stringify(soundBox)}`);
    await pause(300);
    let entries = await since(page, 'open topic');
    assert.equal(entries.filter((entry) => entry.type === 'sfx' && entry.role === 'ui-tap').length, 1, `the first tap plays ui-tap once on the audio clock, saw ${JSON.stringify(entries)}`);
    assert.equal(entries.filter((entry) => entry.type === 'element-play' && entry.role === 'ui-tap').length, 0, 'the first tap never falls back to a cold element');

    let lastTap = Date.now();
    const tap = async (locator) => {
      const wait = 350 - (Date.now() - lastTap);
      if (wait > 0) await pause(wait);
      await locator.click();
      lastTap = Date.now();
    };
    const answer = async (wrong = false, label = null) => {
      const vote = page.locator('[data-role="phone-vote-container"]');
      const entry = key.get(await vote.getAttribute('data-question-id'));
      const format = await currentFormat(page);
      // A format can take several taps to fill (sort, match, who's due), so the sounds are measured from its answering tap.
      if (format) await answerFormat(page, format, { miss: wrong, tap, beforeSubmit: async () => { if (label) await mark(page, label); } });
      else if (entry.kind === 'order') {
        await tap(page.locator('[data-action="submit-order"]').filter({ visible: true }).first());
      } else {
        const choices = await vote.locator('[data-choice]').filter({ visible: true }).evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-choice')));
        await tap(vote.locator(`[data-choice="${wrong ? choices.find((choice) => choice !== entry.right) : entry.right}"]`).filter({ visible: true }).first());
      }
      await page.locator('[data-role="phone-reveal"][data-screen="combined"]').waitFor();
    };

    // An answer: one tap sound at most, and exactly one reveal sting.
    for (let question = 1; question <= 3; question += 1) {
      await mark(page, `answer ${question}`);
      await answer(question === 2, `answer ${question}`);
      await pause(500);
      entries = await since(page, `answer ${question}`);
      const stings = entries.filter((entry) => entry.type === 'sfx' && /^reveal-[ab]$/.test(entry.role));
      assert.equal(stings.length, 1, `answer ${question}: one reveal sting, saw ${JSON.stringify(entries)}`);
      assert.ok(effects(entries, 'ui-tap') <= 1, `answer ${question}: the answer tap sounds once at most, saw ${JSON.stringify(entries)}`);
      for (const role of new Set(entries.filter((entry) => entry.type === 'sfx').map((entry) => entry.role))) {
        assert.equal(entries.filter((entry) => entry.type === 'sfx' && entry.role === role).length, 1, `answer ${question}: ${role} plays once`);
      }
      // Next moves on: one tap, the reveal sting stopped if it still sounded, and no sting replays.
      await mark(page, `next ${question}`);
      await tap(page.locator('[data-action="solo-next"]'));
      await page.locator('[data-role="phone-vote-container"]').waitFor();
      await pause(400);
      entries = await since(page, `next ${question}`);
      assert.equal(effects(entries, 'ui-tap'), 1, `next ${question}: Next sounds once, saw ${JSON.stringify(entries)}`);
      assert.equal(entries.filter((entry) => entry.type === 'sfx' && /^reveal-/.test(entry.role)).length, 0, `next ${question}: no reveal sting replays`);
    }

    // A reveal, then straight back to the topics: the sting stops, the bed fades, nothing plays on under the list.
    await answer();
    await mark(page, 'leave');
    await tap(page.locator('[data-action="solo-leave"]'));
    await page.locator('[data-role="solo-topics"]').waitFor();
    await pause(2_500);
    entries = await since(page, 'leave');
    assert.equal(entries.filter((entry) => entry.type === 'sfx' && entry.role !== 'ui-tap').length, 0, `leaving starts no effect but its tap, saw ${JSON.stringify(entries)}`);
    // The topics have their own bed (2026-11-12), so the one thing still sounding is that bed, never the round's.
    assert.deepEqual(await page.evaluate(() => window.__audioPlaying()), ['menu-soft-loop'], 'only the topics bed sounds on the topics');

    // Hidden and back: the context suspends, then resumes.
    await page.locator('[data-topic="rsv"]').click();
    await page.locator('[data-role="phone-vote-container"]').waitFor();
    await mark(page, 'hide');
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await pause(200);
    entries = await since(page, 'hide');
    assert.ok(entries.some((entry) => entry.type === 'ctx-suspend'), `a hidden page suspends its audio, saw ${JSON.stringify(entries)}`);
    assert.deepEqual(await page.evaluate(() => window.__audioPlaying()), [], 'no element plays while the page is hidden');
    await mark(page, 'show');
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await pause(200);
    entries = await since(page, 'show');
    assert.ok(entries.some((entry) => entry.type === 'ctx-resume'), `a returning page resumes its audio, saw ${JSON.stringify(entries)}`);

    // Mute from the reveal's bar: nothing plays after, on any screen, and it survives a reload.
    await answer();
    await tap(page.locator('[data-action="solo-sound"]'));
    assert.equal(await page.locator('[data-action="solo-sound"]').getAttribute('data-muted'), 'true');
    await mark(page, 'muted');
    await tap(page.locator('[data-action="solo-next"]'));
    await page.locator('[data-role="phone-vote-container"]').waitFor();
    await answer();
    // With sound off the bed is paused, not left decoding under a master level of zero (2026-11-13).
    await pause(800);
    assert.deepEqual(await page.evaluate(() => window.__audioPlaying()), [], 'muted solo plays no bed at all');
    await tap(page.locator('[data-action="solo-leave"]'));
    await page.locator('[data-role="solo-topics"]').waitFor();
    await pause(300);
    entries = await since(page, 'muted');
    assert.equal(entries.filter((entry) => entry.type === 'sfx' || (entry.type === 'element-play' && !/(loop|menu|closing|deliberat|countdown|showdown|walkin|title)/.test(entry.role))).length, 0, `muted plays no effect, saw ${JSON.stringify(entries)}`);
    await page.reload({ waitUntil: 'load' });
    await page.locator('[data-role="solo-topics"]').waitFor();
    assert.equal(await page.evaluate(() => localStorage.getItem('vrc_audio_muted')), 'true', 'mute is saved');
    assert.equal(await page.locator('[data-action="solo-sound"]').getAttribute('data-muted'), 'true', 'mute holds after a reload');
    assert.deepEqual(errors, [], 'no page errors');
    await context.close();
  } finally {
    await browser.close();
    if (child) child.kill('SIGTERM');
  }
});

// Music carries the whole journey (Kevin, 2026-11-12: "Is the music carrying throughout too?"). With sound on, a music
// source is audible (an element playing, not paused, volume above 0) at every step: the landing, the topics, three
// questions and their reveals, the results, the topics again, the landing, About and back. A sampler in the page also
// records the longest stretch with nothing audible, so a cut between two steps fails even when both ends play.
test('with sound on, music carries from the landing through a round, the results, About and back', { timeout: 300_000 }, async () => {
  const { child, origin } = BASE_URL ? { child: null, origin: BASE_URL } : await startVite();
  const browser = wrapBrowserAgainstViteAutoReload(await chromium.launch({ headless: true }));
  const key = await answerKey();
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await context.addInitScript(instrumentAudio);
    // Every 50ms: is anything audible? The longest silent run since the watch began, across the whole page life.
    await context.addInitScript(() => {
      const state = { watching: false, silentSince: null, longest: 0, where: '' };
      Object.defineProperty(window, '__musicWatch', { value: state });
      setInterval(() => {
        if (!state.watching) return;
        const audible = window.__audioPlaying().length > 0;
        const now = performance.now();
        if (audible) { state.silentSince = null; return; }
        if (state.silentSince === null) state.silentSince = now;
        const run = now - state.silentSince;
        if (run > state.longest) { state.longest = run; state.where = location.pathname; }
      }, 50);
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    let lastTap = 0;
    const tap = async (locator) => {
      const wait = 350 - (Date.now() - lastTap);
      if (wait > 0) await pause(wait);
      await locator.click();
      lastTap = Date.now();
    };
    const steps = [];
    const audible = async (step) => {
      await pause(400);
      const playing = await page.evaluate(() => window.__audioPlaying());
      steps.push({ step, playing });
      assert.ok(playing.length > 0, `${step}: music is audible, saw nothing playing. Steps so far ${JSON.stringify(steps)}`);
    };

    await page.goto(`${origin}/`, { waitUntil: 'load' });
    await page.locator('[data-role="entry-audio-toggle"]').click();
    await page.evaluate(() => { window.__musicWatch.watching = true; });
    await audible('landing');

    await page.getByRole('button', { name: 'Play on your own' }).click();
    await page.locator('[data-role="solo-topics"]').waitFor();
    // The watch lives in the page, so a full page load would have reset it. It has to still be on.
    assert.equal(await page.evaluate(() => window.__musicWatch.watching), true, 'Play on your own stays in the same page, so its music can carry');
    await audible('topics');

    await tap(page.locator('[data-topic="big-picture"]'));
    for (let number = 1; number <= 30; number += 1) {
      const vote = page.locator('[data-role="phone-vote-container"]');
      await vote.waitFor();
      if (number <= 3) await audible(`question ${number}`);
      const entry = key.get(await vote.getAttribute('data-question-id'));
      const format = await currentFormat(page);
      if (format) await answerFormat(page, format, { tap });
      else if (entry.kind === 'order') await tap(page.locator('[data-action="submit-order"]').filter({ visible: true }).first());
      else await tap(vote.locator(`[data-choice="${entry.right}"]`).filter({ visible: true }).first());
      await page.locator('[data-role="phone-reveal"][data-screen="combined"]').waitFor();
      if (number <= 3) await audible(`reveal ${number}`);
      const next = page.locator('[data-action="solo-next"]');
      const step = await next.getAttribute('data-step');
      await tap(next);
      if (step === 'score') break;
    }
    await page.locator('[data-role="phone-closing"]').waitFor();
    await audible('results');

    await tap(page.locator('[data-action="solo-topics"]'));
    await page.locator('[data-role="solo-topics"]').waitFor();
    await audible('topics again');

    await page.locator('a.solo-topics__back').click();
    await page.locator('[data-screen="entry"]').waitFor();
    await audible('landing again');

    await page.locator('.entry-footer a[href="/about"]').click();
    await page.waitForURL(`${origin}/about`);
    assert.equal(await page.evaluate(() => window.__musicWatch.watching), true, 'About opens in the same page');
    await audible('About');

    await page.goBack();
    await page.locator('[data-screen="entry"]').waitFor();
    await audible('back to the landing');

    const watch = await page.evaluate(() => ({ longest: window.__musicWatch.longest, where: window.__musicWatch.where }));
    assert.ok(watch.longest <= 250, `the music never drops for more than 250ms, the longest gap was ${Math.round(watch.longest)}ms on ${watch.where}`);
    assert.deepEqual(errors, [], 'no page errors');
    await context.close();
  } finally {
    await browser.close();
    if (child) child.kill('SIGTERM');
  }
});

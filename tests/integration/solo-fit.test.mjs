// Solo fits one screen (2026-11-12, Kevin: "the stuff in solo mode needs to always fit on one screen without need to
// scroll when playing"). At 390x844, 430x932, 375x667, 390x664, 375x548 and 430x745 (Chrome on an iPhone's visible
// page, 2026-11-13) it plays a whole round of every topic from the answer
// key, missing every third question so both verdicts show, and on every play screen (each answer page, each order page,
// the reveal and the close) it asserts the page does not scroll: document scrollHeight <= innerHeight + 1, and no
// element inside the page holds content that would need its own scroll, and that every button, link and slider on it is
// at least 44 by 44 CSS pixels as drawn (a zoomed-down screen counts at its drawn size). Today plays every topic. The
// other three looks play VOF_SOLO_FIT_LOOK_TOPICS (flu, tetanus and big-picture, which between them deal every format),
// because their sets change the room a screen has. VOF_SOLO_FIT_LOOKS picks the looks. Run under `node --import tsx`.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';
import test from 'node:test';
import { chromium } from 'playwright';
import { wrapBrowserAgainstViteAutoReload } from './render-harness.mjs';
import { answerKey } from './solo-answer-key.mjs';
import { SOLO_FORMATS, answerFormat } from './solo-format-answer.mjs';
import { SOLO_TOPICS } from '../../src/data/decks/topics/index.ts';

const EVIDENCE = process.env.VOF_SOLO_EVIDENCE_DIR ?? 'work/solo-fit';
const SHOTS = process.env.VOF_SOLO_FIT_SHOTS ?? null;
const BASE_URL = process.env.VOF_BASE_URL?.replace(/\/$/, '') || null;
const SIZES = (process.env.VOF_SOLO_FIT_VIEWPORTS ?? '390x844,430x932,375x667,390x664,375x548,430x745').split(',').map((size) => {
  const [width, height] = size.trim().split('x').map(Number);
  return { name: `${width}x${height}`, viewport: { width, height } };
});
const TOPICS = process.env.VOF_SOLO_FIT_TOPICS ? process.env.VOF_SOLO_FIT_TOPICS.split(',') : SOLO_TOPICS.map((topic) => topic.id);
// Every solo format must come up in a full sweep at every size, so a format that stops being dealt cannot pass by absence.
const FORMATS = SOLO_FORMATS;
const LOOKS = (process.env.VOF_SOLO_FIT_LOOKS ?? 'today,studio,casefile,seventies').split(',').map((look) => look.trim()).filter(Boolean);
const LOOK_TOPICS = (process.env.VOF_SOLO_FIT_LOOK_TOPICS ?? 'flu,tetanus,big-picture').split(',');
const topicsFor = (look) => (look === 'today' || process.env.VOF_SOLO_FIT_TOPICS ? TOPICS : LOOK_TOPICS);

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

// What would scroll: the page itself, and any element whose content runs past its own box while it is set to scroll.
async function measure(page) {
  await page.evaluate(() => document.fonts.ready.then(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))));
  return page.evaluate(() => {
    const root = document.scrollingElement;
    const offenders = [];
    if (root.scrollHeight > innerHeight + 1) offenders.push(`page ${root.scrollHeight}>${innerHeight}`);
    // Fitting the height must never cost the width: a fitted screen that runs off the side is no fit at all.
    if (root.scrollWidth > innerWidth + 1) offenders.push(`page wide ${root.scrollWidth}>${innerWidth}`);
    const content = document.querySelector('[data-role="phone-content"]');
    if (content && content.scrollWidth > content.clientWidth + 1) offenders.push(`phone-content wide ${content.scrollWidth}>${content.clientWidth}`);
    // Which fit step the screen settled on, so a failure says how far the fit had gone.
    const fitted = document.querySelector('.solo-fit');
    if (content && fitted && content.scrollHeight > content.clientHeight + 1) offenders.push(`content ${content.scrollHeight}>${content.clientHeight} at fit step ${fitted.dataset.fitStep ?? 'none'}`);
    for (const element of document.querySelectorAll('body *')) {
      const style = getComputedStyle(element);
      if (!/(auto|scroll)/.test(style.overflowY)) continue;
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      if (element.scrollHeight > element.clientHeight + 1) {
        const name = element.getAttribute('data-role') || `${element.tagName.toLowerCase()}.${String(element.className).trim().split(/\s+/)[0]}`;
        offenders.push(`${name} ${element.scrollHeight}>${element.clientHeight}`);
      }
    }
    // Every control is at least 44 by 44 as drawn. A screen that zooms down to fit still has to keep that size.
    const small = new Set();
    for (const element of document.querySelectorAll('button, a[href], input[type="range"], [role="button"]')) {
      const style = getComputedStyle(element);
      if (style.display === 'none' || style.visibility === 'hidden' || element.closest('[hidden], [inert], .sr-only')) continue;
      const rect = element.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      if (rect.width < 43.5 || rect.height < 43.5) {
        const name = element.getAttribute('data-action') || element.getAttribute('data-role') || `${element.tagName.toLowerCase()}.${String(element.className).trim().split(/\s+/)[0]}`;
        small.add(`${name} ${Math.round(rect.width * 10) / 10}x${Math.round(rect.height * 10) / 10}`);
      }
    }
    for (const entry of small) offenders.push(`small target ${entry}`);
    return offenders;
  });
}

async function playTopic(page, size, look, topic, key, failures, shot, seenKinds = new Set(), seenFormats = new Set()) {
  let lastTap = 0;
  const tap = async (locator) => {
    const wait = 350 - (Date.now() - lastTap);
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    await locator.click();
    lastTap = Date.now();
  };
  const check = async (where) => {
    const offenders = await measure(page);
    if (offenders.length) {
      failures.push(`${size.name} ${look} ${topic} ${where}: ${offenders.join(', ')}`);
      await page.screenshot({ path: path.join(EVIDENCE, `overflow-${size.name}-${look}-${topic}-${where}`.replace(/[^a-z0-9-]+/gi, '-') + '.png') }).catch(() => {});
    }
  };
  await page.locator(`[data-topic="${topic}"]`).click();
  for (let number = 1; number <= 30; number += 1) {
    const vote = page.locator('[data-role="phone-vote-container"]');
    await vote.waitFor();
    const id = await vote.getAttribute('data-question-id');
    const entry = key.get(id);
    assert.ok(entry, `${size.name} ${look} ${topic} q${number}: ${id} is in the answer key`);
    const format = await page.locator('[data-role="phone-dock"]').getAttribute('data-format').catch(() => null);
    if (format) seenFormats.add(format);
    // A format shows as its own screen, so it is looked at on its own, apart from the plain kind it scores as.
    const shown = format ? `format-${format}` : entry.kind;
    const firstOfKind = !seenKinds.has(shown);
    seenKinds.add(shown);
    const showOptions = page.locator('[data-action="show-answer-options"]').filter({ visible: true });
    if (await showOptions.count()) {
      await check(`q${number}-${shown}-question`);
      await showOptions.first().click();
    }
    await check(`q${number}-${shown}-answers`);
    if (firstOfKind && shot) await shot(`${shown}`);
    if (firstOfKind && shot && entry.kind === 'order' && await page.locator('[data-action="next-order-page"]').filter({ visible: true }).count()) {
      await page.locator('[data-action="next-order-page"]').filter({ visible: true }).first().click();
      await shot('order-page2');
      await page.locator('[data-action="previous-order-page"], [data-action="prev-order-page"]').filter({ visible: true }).first().click().catch(() => {});
    }
    const miss = number % 3 === 0;
    if (format) {
      await answerFormat(page, format, { miss, check, where: `q${number}-${shown}` });
    } else if (entry.kind === 'order') {
      // Pages through any paged order to check each page, then puts the steps in order with their move buttons.
      for (let turn = 0; turn < 6; turn += 1) {
        const nextPage = page.locator('[data-action="next-order-page"]').filter({ visible: true });
        if (!(await nextPage.count())) break;
        await nextPage.first().click();
        await check(`q${number}-order-page${turn + 2}`);
      }
      const target = (miss ? [...entry.steps].reverse() : entry.steps).map((text) => text.trim());
      for (let slot = 0; slot < target.length; slot += 1) {
        for (let guard = 0; guard < target.length; guard += 1) {
          const labels = (await page.locator('.phone-order-step__label').allInnerTexts()).map((text) => text.trim());
          const at = labels.indexOf(target[slot]);
          if (at < 0 || at <= slot) break;
          const move = page.locator('.phone-order-step').nth(at).locator('[data-role="order-move-up"]');
          if (!(await move.isVisible())) break;
          await move.click();
        }
      }
      for (let turn = 0; turn < 6; turn += 1) {
        const submit = page.locator('[data-action="submit-order"]').filter({ visible: true });
        if (await submit.count()) { await tap(submit.first()); break; }
        await page.locator('[data-action="next-order-page"]').filter({ visible: true }).first().click();
      }
    } else {
      const choices = await vote.locator('[data-choice]').filter({ visible: true }).evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-choice')));
      const pick = miss ? choices.find((choice) => choice !== entry.right) : entry.right;
      const choice = vote.locator(`[data-choice="${pick ?? choices[0]}"]`).filter({ visible: true }).first();
      await tap(choice);
      // This suite measures fit, not tap timing (solo-play.test.mjs owns that), so a tap that lands inside a
      // screen's settle is simply made again.
      const revealed = await page.locator('[data-role="phone-reveal"][data-screen="combined"]').waitFor({ timeout: 4000 }).then(() => true, () => false);
      if (!revealed && await choice.isVisible()) await tap(choice);
    }
    await page.locator('[data-role="phone-reveal"][data-screen="combined"]').waitFor();
    await page.locator('[data-role="takeaway-card"]').waitFor();
    if (format) await page.locator('[data-role="format-reveal"]').first().waitFor();
    await check(`q${number}-${shown}-reveal`);
    if (firstOfKind && shot) await shot(`${shown}-reveal`);
    // A short phone pages an order's right answer two steps at a time. Each page has to fit too.
    for (let turn = 0; turn < 6; turn += 1) {
      const nextSteps = page.locator('[data-action="next-correct-order-page"]').filter({ visible: true });
      if (!(await nextSteps.count())) break;
      await nextSteps.first().click();
      await check(`q${number}-order-reveal-page${turn + 2}`);
    }
    const next = page.locator('[data-action="solo-next"]');
    const step = await next.getAttribute('data-step');
    await tap(next);
    if (step === 'score') break;
  }
  await page.locator('[data-role="phone-closing"]').waitFor();
  // The close runs its own count-up, so let it settle before measuring.
  await page.waitForTimeout(400);
  await page.waitForTimeout(900);
  await check('closing');
  if (shot && !seenKinds.has('closing')) { seenKinds.add('closing'); await shot('closing'); }
  await tap(page.locator('[data-action="solo-topics"]'));
  await page.locator('[data-role="solo-topics"]').waitFor();
}

test('every solo play screen fits one phone screen without scrolling', { timeout: 30 * 60_000 }, async () => {
  const { child, origin } = BASE_URL ? { child: null, origin: BASE_URL } : await startVite();
  const browser = wrapBrowserAgainstViteAutoReload(await chromium.launch({ headless: true }));
  await fs.mkdir(EVIDENCE, { recursive: true });
  if (SHOTS) await fs.mkdir(SHOTS, { recursive: true });
  const key = await answerKey();
  const failures = [];
  try {
    const runs = SIZES.flatMap((size) => LOOKS.map((look) => ({ size, look })));
    // A few contexts at a time, so a sweep of every size in every look does not starve its own pages.
    const queue = [...runs];
    const worker = async () => { for (let next = queue.shift(); next; next = queue.shift()) await sweep(next.size, next.look); };
    const sweep = async (size, look) => {
      const context = await browser.newContext({ viewport: size.viewport, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
      await context.addInitScript(() => { try { localStorage.setItem('vrc_audio_muted', 'true'); } catch { /* storage can be unavailable */ } });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (error) => errors.push(String(error)));
      await page.goto(`${origin}/play?look=${look}`, { waitUntil: 'load' });
      await page.locator('[data-role="solo-topics"]').waitFor();
      // The first of each format, its reveal and one close, at the two sizes asked for, are enough to look at.
      const shotKinds = new Set();
      const seenFormats = new Set();
      for (const topic of topicsFor(look)) {
        const shot = SHOTS
          ? (name) => page.screenshot({ path: path.join(SHOTS, `vof-fit-${look}-${size.name}-${name}.png`) })
          : null;
        try {
          await playTopic(page, size, look, topic, key, failures, shot, shotKinds, seenFormats);
        } catch (error) {
          failures.push(`${size.name} ${look} ${topic}: the round did not finish, ${error.message.split('\n')[0]}`);
          await page.screenshot({ path: path.join(EVIDENCE, `stuck-${size.name}-${look}-${topic}.png`) }).catch(() => {});
          await page.goto(`${origin}/play?look=${look}`, { waitUntil: 'load' });
          await page.locator('[data-role="solo-topics"]').waitFor();
        }
      }
      assert.deepEqual(errors, [], `${size.name} ${look}: no page errors`);
      if (!process.env.VOF_SOLO_FIT_TOPICS) {
        const missing = FORMATS.filter((format) => !seenFormats.has(format));
        if (missing.length) failures.push(`${size.name} ${look}: the sweep never met ${missing.join(', ')}`);
      }
      console.log(`SOLO_FIT_FORMATS ${size.name} ${look}: ${[...seenFormats].sort().join(',') || 'none'}`);
      await context.close();
    };
    await Promise.all(Array.from({ length: Number(process.env.VOF_SOLO_FIT_WORKERS ?? 6) }, worker));
  } finally {
    await browser.close();
    if (child) child.kill('SIGTERM');
  }
  assert.deepEqual(failures, [], `every play screen fits:\n${failures.join('\n')}`);
});

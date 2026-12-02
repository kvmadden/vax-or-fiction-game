// One look per device (2026-11-12). The owner asked for "option to switch theme on the main landing screen and have it
// carry throughout everywhere". On a 390x844 phone this picks Case file from the landing screen's look control, then proves
// the pick: it applies to the landing at once, survives a reload, carries to a site page, and dresses solo play's topic
// list, a question and its reveal. Picking Today again takes every mark off. A control below 44px fails it.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import test from 'node:test';
import { chromium } from 'playwright';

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

const lookOf = (page) => page.evaluate(() => document.documentElement.dataset.look ?? 'today');

async function waitForLook(page, look) {
  if (look === 'today') await page.waitForFunction(() => !document.documentElement.dataset.look);
  else await page.waitForFunction((want) => document.documentElement.dataset.look === want, look);
}

test('a look picked on the landing screen persists across a reload and dresses the site pages and solo play', { timeout: 120_000 }, async () => {
  const server = BASE_URL ? null : await startVite();
  const origin = BASE_URL ?? server.origin;
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
    await context.addInitScript(() => { try { localStorage.setItem('vrc_audio_muted', 'true'); } catch { /* storage can be blocked */ } });
    const page = await context.newPage();
    await page.goto(`${origin}/`);
    await page.locator('[data-screen="entry"]').waitFor();
    assert.equal(await lookOf(page), 'today', 'a device that never picked opens on Today');

    // The control is a 44px or larger target beside the music toggle, and the three ways to play stay where they were.
    const toggle = page.locator('[data-role="entry-look-toggle"]');
    const before = await page.locator('.entry-actions button').evaluateAll((buttons) => buttons.map((button) => Math.round(button.getBoundingClientRect().top)));
    const box = await toggle.boundingBox();
    assert.ok(box && box.width >= 44 && box.height >= 44, `the look control is at least 44px, got ${box?.width}x${box?.height}`);
    await toggle.tap();
    const sheet = page.locator('[data-role="entry-look-sheet"]');
    await sheet.waitFor();
    const options = sheet.locator('[data-look-option]');
    assert.equal(await options.count(), 4, 'the sheet offers the four looks');
    for (const option of await options.all()) {
      const size = await option.boundingBox();
      assert.ok(size && size.height >= 44, 'every look is a 44px or larger target');
    }
    await sheet.locator('[data-look-option="casefile"]').tap();
    await waitForLook(page, 'casefile');
    assert.equal(await page.evaluate(() => localStorage.getItem('vof:show-look')), 'casefile', 'the device remembers the pick');
    await sheet.getByRole('button', { name: 'Done' }).tap();
    await sheet.waitFor({ state: 'hidden' });
    assert.equal(await page.locator('[data-role="look-page-art"] [data-look-layer="casefile"]').count(), 1, 'the landing wears the Case file set');
    const after = await page.locator('.entry-actions button').evaluateAll((buttons) => buttons.map((button) => Math.round(button.getBoundingClientRect().top)));
    assert.deepEqual(after, before, 'the look control never moves the three ways to play');

    await page.reload();
    await page.locator('[data-screen="entry"]').waitFor();
    await waitForLook(page, 'casefile');

    await page.goto(`${origin}/about`);
    await page.locator('[data-screen="site-page"]').waitFor();
    await waitForLook(page, 'casefile');

    await page.goto(`${origin}/play`);
    await page.locator('[data-role="solo-topics"]').waitFor();
    await waitForLook(page, 'casefile');
    assert.equal(await page.locator('[data-role="phone-backdrop"] [data-look-layer="casefile"]').count(), 1, 'the topic list wears the Case file set');
    await page.locator('[data-topic="hpv"]').click();
    const vote = page.locator('[data-role="phone-vote-container"]');
    await vote.waitFor();
    assert.equal(await lookOf(page), 'casefile', 'a solo question wears the pick');
    const order = vote.locator('[data-action="submit-order"]').filter({ visible: true });
    if (await order.count()) await order.first().click();
    else await vote.locator('[data-choice]').filter({ visible: true }).first().click();
    await page.locator('[data-role="phone-reveal"]').waitFor();
    assert.equal(await lookOf(page), 'casefile', 'and so does its reveal');

    // Today takes every mark off again.
    await page.goto(`${origin}/`);
    await page.locator('[data-role="entry-look-toggle"]').tap();
    await page.locator('[data-role="entry-look-sheet"] [data-look-option="today"]').tap();
    await waitForLook(page, 'today');
    await page.reload();
    await page.locator('[data-screen="entry"]').waitFor();
    assert.equal(await lookOf(page), 'today', 'Today is remembered too');
  } finally {
    await browser.close();
    server?.child.kill('SIGTERM');
  }
});

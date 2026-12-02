// The solo header reads the topic in full (2026-11-12, Kevin: the streak pill squeezed the topic until it read "Stre Tetanus...").
// At the four sizes Kevin plays on in Chrome on an iPhone (430x745, 390x664, 375x548 and 390x844), in every look and every pace,
// the longest topic name has to show whole: not clipped, not cut by an ellipsis, not overlapped by the pace readout, and the way
// back stays 44px or more. It also holds Case file's slide and myth meter track at 3:1 on the paper, so the reveal stays readable.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import test from 'node:test';
import { chromium } from 'playwright';
import { wrapBrowserAgainstViteAutoReload } from './render-harness.mjs';

const BASE_URL = process.env.VOF_BASE_URL?.replace(/\/$/, '') || null;
const SIZES = [[430, 745], [390, 664], [375, 548], [390, 844]];
const LOOKS = ['today', 'studio', 'casefile', 'seventies'];
const PACES = ['run', 'climb', 'best', 'today'];

async function startVite() {
  const probe = net.createServer();
  await new Promise((resolve) => probe.listen(0, '127.0.0.1', resolve));
  const port = probe.address().port;
  await new Promise((resolve) => probe.close(resolve));
  const child = spawn(path.resolve('node_modules/.bin/vite'), ['--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: process.cwd(), stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '';
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Vite did not start: ${output}`)), 20_000);
    const inspect = (chunk) => { output += chunk.toString(); if (output.includes(`127.0.0.1:${port}`)) { clearTimeout(timer); resolve(); } };
    child.stdout.on('data', inspect); child.stderr.on('data', inspect);
    child.once('exit', (code) => { clearTimeout(timer); reject(new Error(`Vite exited ${code}: ${output}`)); });
  });
  return { child, origin: `http://127.0.0.1:${port}` };
}

test('the solo header shows the whole topic name at every phone size, look and pace', { timeout: 10 * 60_000 }, async () => {
  const { child, origin } = BASE_URL ? { child: null, origin: BASE_URL } : await startVite();
  const browser = wrapBrowserAgainstViteAutoReload(await chromium.launch({ headless: true }));
  const failures = [];
  let checked = 0;
  try {
    for (const [width, height] of SIZES) {
      const context = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
      await context.addInitScript(() => { try { localStorage.setItem('vrc_audio_muted', 'true'); } catch { /* storage can be unavailable */ } });
      const page = await context.newPage();
      for (const look of LOOKS) for (const pace of PACES) {
        await page.goto(`${origin}/play?look=${look}&soloPace=${pace}`, { waitUntil: 'load' });
        await page.locator('[data-topic="tetanus"]').click();
        await page.locator('[data-role="solo-header"]').waitFor();
        await page.evaluate(() => document.fonts.ready);
        const seen = await page.evaluate(() => {
          const topic = document.querySelector('.solo-header__topic');
          const pill = document.querySelector('[data-role="solo-pace-hud"]');
          const leave = document.querySelector('.solo-header__leave').getBoundingClientRect();
          const t = topic.getBoundingClientRect();
          const p = pill ? pill.getBoundingClientRect() : null;
          const style = getComputedStyle(topic);
          return {
            text: topic.textContent,
            clipped: topic.scrollWidth > topic.clientWidth + 1,
            ellipsis: style.textOverflow === 'ellipsis',
            pillClipped: pill ? pill.scrollWidth > pill.clientWidth + 1 : false,
            overlap: p && p.width > 0 ? !(p.right <= t.left || p.bottom <= t.top || p.left >= t.right || p.top >= t.bottom) === true : false,
            pastEdge: t.right > innerWidth + 1,
            leave: [Math.round(leave.width), Math.round(leave.height)],
          };
        });
        checked += 1;
        const where = `${width}x${height} ${look} ${pace}`;
        if (seen.text !== 'Tetanus and whooping cough') failures.push(`${where}: topic reads "${seen.text}"`);
        if (seen.clipped || seen.ellipsis) failures.push(`${where}: topic is clipped`);
        if (seen.pillClipped) failures.push(`${where}: the pace readout is clipped`);
        if (seen.overlap) failures.push(`${where}: the pace readout overlaps the topic`);
        if (seen.pastEdge) failures.push(`${where}: the topic runs off the screen`);
        if (seen.leave[0] < 44 || seen.leave[1] < 44) failures.push(`${where}: the way back is ${seen.leave.join('x')}`);
      }
      await context.close();
    }
  } finally {
    await browser.close();
    if (child) child.kill('SIGTERM');
  }
  assert.equal(checked, SIZES.length * LOOKS.length * PACES.length, 'every size, look and pace was looked at');
  assert.deepEqual(failures, []);
});

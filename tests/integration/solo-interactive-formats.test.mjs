// Solo's interactive formats in a real browser (Kevin, 2026-11-12: "I want a fun variety of question types that are fun
// to interact with."). At 390x844 and 375x667 it plays each one with its own gesture: a swipe dragged off the card, a
// sort dragged chip by chip (and a chip placed by tap), a match tapped pair by pair, and a slide dragged to a snap.
// Each question screen must fit with no scroll, every control must be 44px or more, and each reveal must show that
// format's own answer moment in view. VOF_FORMAT_SHOTS=<dir> saves a screenshot mid-interaction and at reveal.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';
import test from 'node:test';
import { chromium } from 'playwright';

const SHOTS = process.env.VOF_FORMAT_SHOTS ?? null;
const VIEWPORTS = (process.env.VOF_FORMAT_VIEWPORTS ?? '390x844,375x667').split(',').map((size) => {
  const [width, height] = size.trim().split('x').map(Number);
  return { name: `${width}x${height}`, viewport: { width, height } };
});
const PREFIX = process.env.VOF_FORMAT_PREFIX ?? 'vof-fmt';
// Topic and the format it carries. Flu holds a sort, a slide and a swipe, and tetanus holds the match. The thinking
// formats: Spot the mistake in flu and in What to say (its longest conversation), Who's due in tetanus (its longest
// cards), Build the answer at the counter, and Myth meter in The big picture. VOF_FORMAT_ONLY=spot,due narrows the run.
const FULL_PLAN = [
  { topic: 'flu', format: 'swipe' },
  { topic: 'flu', format: 'sort' },
  { topic: 'flu', format: 'slide' },
  { topic: 'tetanus', format: 'match' },
  { topic: 'flu', format: 'spot' },
  { topic: 'what-to-say', format: 'spot' },
  { topic: 'tetanus', format: 'due' },
  { topic: 'at-the-counter', format: 'craft' },
  { topic: 'big-picture', format: 'meter' },
];
const ONLY = process.env.VOF_FORMAT_ONLY ? new Set(process.env.VOF_FORMAT_ONLY.split(',')) : null;
const PLAN = ONLY ? FULL_PLAN.filter((entry) => ONLY.has(entry.format)) : FULL_PLAN;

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

/** The page's scroll overflow, both ways, and every visible control under 44px in the answer area. */
async function fit(page) {
  return page.evaluate(() => {
    const root = document.scrollingElement ?? document.documentElement;
    // The page itself, and any scrolling container the solo shell uses, must hold still.
    const scrollers = [root, ...document.querySelectorAll('*')].filter((element) => {
      const style = getComputedStyle(element);
      return element === root || /(auto|scroll)/.test(style.overflowY);
    }).filter((element) => element.scrollHeight - element.clientHeight > 1);
    const small = [...document.querySelectorAll('[data-role="phone-dock"] button, [data-role="phone-dock"] input, [data-role="solo-controls"] button')]
      .filter((element) => element.getClientRects().length > 0 && !element.classList.contains('sr-only'))
      .map((element) => ({ element, rect: element.getBoundingClientRect() }))
      .filter(({ rect }) => rect.height < 43.5 || rect.width < 43.5)
      .map(({ element, rect }) => `${element.dataset.role ?? element.dataset.action ?? element.className} ${Math.round(rect.width)}x${Math.round(rect.height)}`);
    return {
      verticalScroll: scrollers.map((element) => `${element === root ? 'page' : element.className || element.tagName} ${element.scrollHeight}>${element.clientHeight}`),
      horizontalScroll: root.scrollWidth > root.clientWidth + 1,
      small,
    };
  });
}

async function inView(page, selector) {
  return page.locator(selector).first().evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return rect.top >= 0 && rect.bottom <= window.innerHeight + 1 && rect.left >= -1 && rect.right <= window.innerWidth + 1;
  });
}

/** Answers whatever plain question is on screen with its first choice, then moves on, until `format` is up. */
async function advanceTo(page, format) {
  for (let step = 0; step < 30; step += 1) {
    await page.waitForSelector('[data-role="phone-dock"], [data-action="solo-next"]', { timeout: 10_000 });
    const here = await page.evaluate(() => document.querySelector('[data-role="phone-dock"]')?.getAttribute('data-format') ?? null);
    if (here === format) return;
    const next = page.locator('[data-action="solo-next"]');
    if (await next.count()) {
      await next.click();
      await page.waitForTimeout(350);
      continue;
    }
    if (here === 'swipe') await page.locator('[data-action="vote-true"]').click();
    else if (here === 'slide' || here === 'meter') await page.locator('[data-action="submit-slide"]').click();
    else if (here === 'spot') {
      await page.locator('[data-role="spot-line"]').first().click();
      await page.locator('[data-action="submit-spot"]').click();
    } else if (here === 'due') await page.locator('[data-action="submit-due"]').click();
    else if (here === 'craft') {
      await page.locator('[data-role="craft-reply"]').first().click();
      await page.locator('[data-action="submit-craft"]').click();
    }
    else if (here === 'sort') {
      const chips = page.locator('[data-role="sort-chip"][data-where="pile"]');
      while (await chips.count()) {
        await chips.first().click();
        await page.locator('[data-role="sort-bucket"][data-bucket="0"]').click();
      }
      await page.locator('[data-action="submit-sort"]').click();
    } else if (here === 'match') {
      const count = await page.locator('[data-role="match-left"]').count();
      for (let index = 0; index < count; index += 1) {
        await page.locator(`[data-role="match-left"][data-index="${index}"]`).click();
        await page.locator(`[data-role="match-right"][data-index="${index}"]`).click();
      }
      await page.locator('[data-action="submit-match"]').click();
    } else if (await page.locator('[data-action="submit-order"]').count()) await page.locator('[data-action="submit-order"]').click();
    else await page.locator('[data-role="phone-dock"] [data-choice]').first().click();
    // A swipe card flies off before it answers, so the next step waits for the reveal rather than a fixed pause.
    await page.locator('[data-action="solo-next"]').first().waitFor({ timeout: 10_000 });
  }
  throw new Error(`never reached a ${format} question`);
}

async function shot(page, name) {
  if (!SHOTS) return;
  await fs.mkdir(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, `${PREFIX}-${name}.png`) });
}

async function drag(page, from, to, steps = 12) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (let index = 1; index <= steps; index += 1) {
    await page.mouse.move(from.x + ((to.x - from.x) * index) / steps, from.y + ((to.y - from.y) * index) / steps);
    await page.waitForTimeout(16);
  }
  return { release: () => page.mouse.up() };
}

// SoloFit and the screen entrance can still move a control for a few frames after it appears, so a gesture starts
// only once the control has held still, or the press lands beside it.
const center = async (locator) => {
  let box = await locator.boundingBox();
  for (let tries = 0; tries < 40; tries += 1) {
    await locator.page().waitForTimeout(50);
    const next = await locator.boundingBox();
    const still = Math.abs(next.x - box.x) < 0.5 && Math.abs(next.y - box.y) < 0.5 && Math.abs(next.width - box.width) < 0.5;
    box = next;
    if (still) break;
  }
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

async function playFormat(page, format, name) {
  const checked = await fit(page);
  assert.deepEqual(checked.verticalScroll, [], `${name}: the ${format} question fits with no scroll`);
  assert.equal(checked.horizontalScroll, false, `${name}: no sideways scroll`);
  assert.deepEqual(checked.small, [], `${name}: every ${format} control is 44px or more`);
  if (format === 'swipe') {
    const card = page.locator('[data-role="swipe-card"]');
    const start = await center(card);
    const gesture = await drag(page, start, { x: start.x + 130, y: start.y + 10 });
    assert.equal(await card.getAttribute('data-lean'), 'fact', `${name}: dragging right leans the card to fact`);
    await shot(page, `${name}-swipe-mid`);
    await gesture.release();
  } else if (format === 'sort') {
    // One chip dragged into Fiction, the rest placed by tap: both routes must work.
    const chip = page.locator('[data-role="sort-chip"][data-where="pile"]').first();
    const target = page.locator('[data-role="sort-bucket"][data-bucket="1"]');
    const gesture = await drag(page, await center(chip), await center(target));
    assert.equal(await page.locator('.fmt-bucket[data-over="true"]').count(), 1, `${name}: a bucket lights up under a dragged chip`);
    await shot(page, `${name}-sort-mid`);
    await gesture.release();
    await page.waitForTimeout(100);
    assert.equal(await page.locator('[data-role="sort-chip"][data-where="bucket"]').count(), 1, `${name}: the dragged chip landed in a bucket`);
    const pile = page.locator('[data-role="sort-chip"][data-where="pile"]');
    while (await pile.count()) {
      await pile.first().click();
      await page.locator('[data-role="sort-bucket"][data-bucket="0"]').click();
    }
    const after = await fit(page);
    assert.deepEqual(after.verticalScroll, [], `${name}: a full sort still fits`);
    await page.locator('[data-action="submit-sort"]').click();
  } else if (format === 'match') {
    const count = await page.locator('[data-role="match-left"]').count();
    for (let index = 0; index < count; index += 1) {
      await page.locator(`[data-role="match-left"][data-index="${index}"]`).click();
      await page.locator(`[data-role="match-right"][data-index="${index}"]`).click();
      if (index === 0) {
        assert.equal(await page.locator('[data-role="match-right"][data-pair="0"]').count(), 1, `${name}: a tapped pair takes its color`);
      }
      if (index === count - 2) await shot(page, `${name}-match-mid`);
    }
    await page.locator('[data-action="submit-match"]').click();
  } else if (format === 'spot') {
    const lines = page.locator('[data-role="spot-line"]');
    assert.ok(await lines.count() >= 2, `${name}: at least two pharmacist lines to choose from`);
    assert.equal(await page.locator('[data-action="submit-spot"]').isDisabled(), true, `${name}: nothing locks before a pick`);
    await lines.last().click();
    assert.equal(await lines.last().getAttribute('data-picked'), 'true', `${name}: the tapped line is picked`);
    await shot(page, `${name}-spot-mid`);
    await page.locator('[data-action="submit-spot"]').click();
  } else if (format === 'due') {
    const cards = page.locator('[data-role="due-card"]');
    assert.equal(await page.locator('[data-action="submit-due"]').textContent(), 'Lock in: none due', `${name}: none due is an answer too`);
    await cards.nth(0).click();
    await cards.nth(1).click();
    assert.equal(await cards.nth(1).getAttribute('data-due'), 'true', `${name}: a tapped card is marked due`);
    await shot(page, `${name}-due-mid`);
    await page.locator('[data-action="submit-due"]').click();
  } else if (format === 'craft') {
    const replies = page.locator('[data-role="craft-reply"]');
    assert.equal(await replies.count(), 3, `${name}: three replies`);
    await replies.nth(1).click();
    await shot(page, `${name}-craft-mid`);
    await page.locator('[data-action="submit-craft"]').click();
  } else if (format === 'slide' || format === 'meter') {
    const input = page.locator('[data-role="slide-input"]');
    const box = await input.boundingBox();
    const gesture = await drag(page, await center(input), { x: box.x + box.width * 0.62, y: box.y + box.height / 2 });
    await gesture.release();
    await page.keyboard.press('ArrowRight');
    assert.equal(await page.locator('[data-role="slide-value"]').getAttribute('data-touched'), 'true', `${name}: the slider moved`);
    await shot(page, `${name}-${format}-mid`);
    await page.locator('[data-action="submit-slide"]').click();
  }
  await page.waitForSelector('[data-role="format-reveal"]', { timeout: 10_000 });
  // Let the reveal's own animation land before judging and capturing it.
  await page.waitForTimeout(1400);
  assert.equal(await page.locator('[data-role="format-reveal"]').first().getAttribute('data-format'), format, `${name}: the ${format} reveal shows`);
  assert.equal(await inView(page, '[data-role="format-reveal"]'), true, `${name}: the ${format} reveal is in view without scrolling`);
  assert.equal(await inView(page, '[data-action="solo-next"]'), true, `${name}: Next is in view at the reveal`);
  const revealFit = await fit(page);
  assert.equal(revealFit.horizontalScroll, false, `${name}: the reveal has no sideways scroll`);
  await shot(page, `${name}-${format}-reveal`);
  return revealFit.verticalScroll;
}

test('each interactive format plays by its own gesture, fits the phone, and reveals its answer', { timeout: 600_000 }, async () => {
  const server = await startVite();
  const browser = await chromium.launch();
  const notes = [];
  try {
    for (const { name, viewport } of VIEWPORTS) {
      for (const { topic, format } of PLAN) {
        const context = await browser.newContext({ viewport, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
        const page = await context.newPage();
        await page.addInitScript(() => { window.localStorage.setItem('vof-muted', '1'); });
        await page.goto(`${server.origin}/play?soloPace=today`, { waitUntil: 'load' });
        await page.locator(`[data-topic="${topic}"]`).click();
        await advanceTo(page, format);
        const revealScroll = await playFormat(page, format, `${name}-${topic}-${format}`);
        notes.push(`${name} ${format} reveal scroll: ${revealScroll.length ? revealScroll.join(' ') : 'none'}`);
        await context.close();
      }
    }
  } finally {
    await browser.close();
    server.child.kill('SIGTERM');
  }
  console.log(`SOLO_FORMAT_PLAY_COVERAGE viewports=${VIEWPORTS.length} formats=${PLAN.length}\n${notes.join('\n')}`);
});

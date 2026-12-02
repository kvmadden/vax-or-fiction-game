// Touch-target regression checks for site pages. A Credits citation link may have a small
// visible text box while its CSS overlay makes the entire card tappable. Measure actual pointer
// reachability at phone and desktop widths, not just the anchor's text rectangle.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import test from 'node:test';
import { chromium } from 'playwright';
import { wrapBrowserAgainstViteAutoReload } from './render-harness.mjs';

async function openPort() {
  const probe = net.createServer();
  await new Promise((resolve) => probe.listen(0, '127.0.0.1', resolve));
  const address = probe.address();
  await new Promise((resolve) => probe.close(resolve));
  return address.port;
}

async function startVite() {
  const port = await openPort();
  const child = spawn(
    path.resolve('node_modules/.bin/vite'),
    ['--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    { cwd: process.cwd(), stdio: ['ignore', 'pipe', 'pipe'] },
  );
  let output = '';
  const ready = new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      child.kill('SIGTERM');
      reject(new Error(`Vite did not start:\n${output}`));
    }, 15_000);
    const inspect = (chunk) => {
      output += chunk.toString();
      if (output.includes(`127.0.0.1:${port}`)) {
        clearTimeout(timer);
        resolve();
      }
    };
    child.stdout.on('data', inspect);
    child.stderr.on('data', inspect);
    child.once('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Vite exited ${code}:\n${output}`));
    });
  });
  await ready;
  return { child, port, origin: `http://127.0.0.1:${port}` };
}

test('the 404 brand link and Credits citation links reach 44px', async (t) => {
  const { child, origin } = await startVite();
  // TB-1 (missing-browser-check.test.mjs, ROT4 2026-09-26): browser starts undefined and launches
  // inside the guarded try, so a rejected launch still reaches the finally that kills the Vite child.
  let browser;

  try {
    browser = wrapBrowserAgainstViteAutoReload(await chromium.launch({ headless: true }));

    await t.test('404 brand link', async () => {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      await page.goto(`${origin}/404.html`, { waitUntil: 'domcontentloaded' });
      await page.locator('.site-404-brand').waitFor({ state: 'attached', timeout: 10000 });
      const box = await page.locator('.site-404-brand').boundingBox();
      await page.close();
      assert.ok(box, 'the 404 brand link must render');
      // 43.9, not a strict 44: the same subpixel-rounding tolerance visual-parity.mjs and
      // show-evidence-details.test.mjs already use for a CSS floor of 44px drawn.
      assert.ok(box.height >= 43.9, `404 brand link height must be at least 44px, measured ${box.height}`);
    });

    await t.test('legal prose links have a real 44px phone tap target', async () => {
      for (const route of ['/privacy', '/terms', '/disclaimer']) {
        const page = await browser.newPage({ viewport: { width: 375, height: 548 } });
        try {
          await page.goto(`${origin}${route}`, { waitUntil: 'domcontentloaded' });
          const anchors = page.locator('.site-page-body p > a');
          const count = await anchors.count();
          assert.ok(count > 0, `${route} should have at least one inline source/contact link`);
          const sizes = await anchors.evaluateAll((links) => links.map((a) => ({
            text: a.textContent,
            height: a.getBoundingClientRect().height,
          })));
          assert.ok(sizes.every((item) => item.height >= 43.9),
            `${route} has a link shorter than 44px: ${JSON.stringify(sizes)}`);
        } finally {
          await page.close();
        }
      }
    });

    await t.test('Debrief source links are reachable at phone and desktop sizes', async () => {
      for (const [width, height] of [[375, 548], [390, 664], [430, 745], [1440, 900]]) {
        const page = await browser.newPage({ viewport: { width, height } });
        try {
          await page.goto(`${origin}/debrief`, { waitUntil: 'domcontentloaded' });
          const sources = page.locator('.debrief-source a');
          await sources.first().waitFor({ state: 'attached', timeout: 10000 });
          const hitAreas = await sources.evaluateAll((links) => links.map((a) => ({
            title: a.textContent?.trim(),
            height: a.getBoundingClientRect().height,
            href: a.getAttribute('href'),
          })));
          assert.ok(hitAreas.length >= 3, `sample debrief must cite three claims at ${width}x${height}`);
          assert.ok(hitAreas.every((link) => link.height >= 43.9),
            `debrief sources must have 44px tap areas at ${width}x${height}: ${JSON.stringify(hitAreas)}`);
          assert.ok(hitAreas.every((link) => link.href && /^https?:/.test(link.href)),
            'debrief source links must retain direct destinations');
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth),
            true, `debrief must not scroll sideways at ${width}x${height}`);
        } finally {
          await page.close();
        }
      }
    });

    await t.test('Credits source cards are tappable across phone and desktop layouts', async () => {
      // The anchor's text box is not the hit target: its ::after overlay covers the entire
      // source card. Check the actual pointer target at two points on every linked card.
      // This prevents a desktop-only pass from masking a phone-sized citation regression.
      for (const [width, height] of [[375, 548], [390, 664], [1440, 900]]) {
        const page = await browser.newPage({ viewport: { width, height } });
        try {
          await page.goto(`${origin}/credits`, { waitUntil: 'domcontentloaded' });
          const disclosure = page.locator('.site-page-citations');
          await disclosure.locator('summary').click();
          assert.equal(await disclosure.evaluate((details) => details.open), true,
            `source list must open with one tap at ${width}x${height}`);
          const cards = page.locator('.site-page-citation-list li:has(a[href])');
          await cards.first().waitFor({ state: 'attached', timeout: 10000 });
          const count = await cards.count();
          assert.ok(count > 0, `Credits must render linked source cards at ${width}x${height}`);

          const hitAreas = [];
          for (let index = 0; index < count; index += 1) {
            const card = cards.nth(index);
            await card.scrollIntoViewIfNeeded();
            hitAreas.push(await card.evaluate((item) => {
              const anchor = item.querySelector('a[href]');
              const rect = item.getBoundingClientRect();
              // Both points are inside the card's border, away from text baseline quirks.
              const points = [
                { x: rect.left + 5, y: rect.top + rect.height / 2 },
                { x: rect.right - 5, y: rect.bottom - 5 },
              ];
              return {
                height: rect.height,
                href: anchor?.getAttribute('href'),
                hits: points.map(({ x, y }) => document.elementFromPoint(x, y)?.closest('a') === anchor),
              };
            }));
          }
          assert.ok(hitAreas.every((item) => item.height >= 43.9),
            `source cards must be at least 44px tall at ${width}x${height}: ${JSON.stringify(hitAreas)}`);
          assert.ok(hitAreas.every((item) => /^https?:\/\//.test(item.href ?? '')),
            `source cards must retain direct external links at ${width}x${height}`);
          assert.ok(hitAreas.every((item) => item.hits.every(Boolean)),
            `every source card must link at both touch points at ${width}x${height}: ${JSON.stringify(hitAreas)}`);
        } finally {
          await page.close();
        }
      }
    });

    await t.test('phone privacy links have 44px targets and a spaced 3+2 navigation', async () => {
      for (const width of [375, 390, 430]) {
        const page = await browser.newPage({ viewport: { width, height: 664 } });
        try {
          await page.goto(`${origin}/privacy`, { waitUntil: 'domcontentloaded' });
          await page.locator('.site-page-body a.site-page-touch-link').first().waitFor({ state: 'attached', timeout: 10000 });
          await page.evaluate(() => document.fonts.ready);
          const links = await page.locator('.site-page-nav-links a, .site-page-body a.site-page-touch-link').evaluateAll((elements) =>
            elements.map((element) => {
              const rect = element.getBoundingClientRect();
              return {
                text: element.textContent?.trim(),
                x: rect.x,
                y: rect.y,
                right: rect.right,
                width: rect.width,
                height: rect.height,
              };
            }),
          );
          assert.equal(links.length, 7, `privacy at ${width} must have five site links and two explicitly expanded help links`);
          const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
          assert.ok(overflow <= 1, `${width}px: Privacy must not scroll horizontally (overflow ${overflow}px)`);
          for (const link of links) {
            assert.ok(link.height >= 43.9, `${width}px: ${link.text} must have a 44px-high tap target, measured ${link.height}`);
            assert.ok(link.x >= -0.5 && link.right <= width + 0.5, `${width}px: ${link.text} must fit inside the viewport`);
          }
          const nav = links.slice(0, 5);
          assert.ok(Math.abs(nav[0].y - nav[1].y) < 1 && Math.abs(nav[1].y - nav[2].y) < 1,
            `${width}px: the first three nav links must share a row`);
          assert.ok(Math.abs(nav[3].y - nav[4].y) < 1 && nav[3].y >= nav[0].y + 44,
            `${width}px: the last two nav links must be on a separate row`);
          for (const [left, right] of [[nav[0], nav[1]], [nav[1], nav[2]], [nav[3], nav[4]]]) {
            assert.ok(right.x - left.right >= 3.9, `${width}px: adjacent nav links need a visible gap`);
          }
        } finally {
          await page.close();
        }
      }
    });

    await t.test('phone privacy links have 44px targets and a spaced 3+2 navigation', async () => {
      for (const width of [375, 390, 430]) {
        const page = await browser.newPage({ viewport: { width, height: 664 } });
        try {
          await page.goto(`${origin}/privacy`, { waitUntil: 'domcontentloaded' });
          await page.locator('.site-page-body a.site-page-touch-link').first().waitFor({ state: 'attached', timeout: 10000 });
          await page.evaluate(() => document.fonts.ready);
          const links = await page.locator('.site-page-nav-links a, .site-page-body a.site-page-touch-link').evaluateAll((elements) =>
            elements.map((element) => {
              const rect = element.getBoundingClientRect();
              return {
                text: element.textContent?.trim(),
                x: rect.x,
                y: rect.y,
                right: rect.right,
                width: rect.width,
                height: rect.height,
              };
            }),
          );
          assert.equal(links.length, 7, `privacy at ${width} must have five site links and two explicitly expanded help links`);
          const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
          assert.ok(overflow <= 1, `${width}px: Privacy must not scroll horizontally (overflow ${overflow}px)`);
          for (const link of links) {
            assert.ok(link.height >= 43.9, `${width}px: ${link.text} must have a 44px-high tap target, measured ${link.height}`);
            assert.ok(link.x >= -0.5 && link.right <= width + 0.5, `${width}px: ${link.text} must fit inside the viewport`);
          }
          const nav = links.slice(0, 5);
          assert.ok(Math.abs(nav[0].y - nav[1].y) < 1 && Math.abs(nav[1].y - nav[2].y) < 1,
            `${width}px: the first three nav links must share a row`);
          assert.ok(Math.abs(nav[3].y - nav[4].y) < 1 && nav[3].y >= nav[0].y + 44,
            `${width}px: the last two nav links must be on a separate row`);
          for (const [left, right] of [[nav[0], nav[1]], [nav[1], nav[2]], [nav[3], nav[4]]]) {
            assert.ok(right.x - left.right >= 3.9, `${width}px: adjacent nav links need a visible gap`);
          }
        } finally {
          await page.close();
        }
      }
    });
  } finally {
    await browser?.close();
    child.kill('SIGTERM');
  }
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { testHarnessNeverOrphansViteOnMissingBrowser, withViteAndBrowser } from './render-harness.mjs';

// 11/12 Kevin views the game on his iPhone in Chrome, whose address bar and toolbar take about a
// fifth of the screen. These are the web areas Chrome actually leaves (measured on live
// vaxorfiction.com): 375x548 is an iPhone SE, 390x664 a 390-wide iPhone, 430x745 a Pro Max. The
// full-screen canonical phone and a laptop ride along. At every size the landing must not scroll,
// and the wordmark, the three ways to play, the five site links and the "Made by" credit must all
// sit inside the first screen. The look sheet must fit too, Done button included.
const SIZES = (process.env.VOF_LANDING_FOLD_VIEWPORTS ?? '375x548,390x664,430x745,390x844,1440x900').split(',').map((size) => {
  const [width, height] = size.split('x').map(Number);
  return { name: size, width, height };
});

// Phones 664px tall or more keep the look they had before the short-screen fit: the wordmark is
// still sized by width alone and the column keeps its 32px rhythm.
const UNCHANGED = new Set(['390x664', '430x745', '390x844']);

function measureLanding() {
  const box = (element) => {
    const rect = element.getBoundingClientRect();
    return { top: Math.round(rect.top), bottom: Math.round(rect.bottom), height: Math.round(rect.height) };
  };
  const named = (selector) => [...document.querySelectorAll(selector)].map((element) => ({
    label: (element.textContent || element.getAttribute('aria-label') || selector).trim().slice(0, 32),
    ...box(element),
  }));
  const hero = document.querySelector('.entry-hero-art');
  return {
    innerHeight,
    innerWidth,
    scrollHeight: document.scrollingElement.scrollHeight,
    required: [
      ...named('.entry-hero-art'),
      ...named('.entry-orientation'),
      ...named('.entry-actions button'),
      ...named('.entry-footer a'),
      ...named('.entry-credit'),
      ...named('[data-role="entry-look-toggle"]'),
      ...named('[data-role="entry-audio-toggle"]'),
    ],
    buttons: named('.entry-actions button'),
    wordmarkSize: parseFloat(getComputedStyle(hero).fontSize),
    columnGap: getComputedStyle(document.querySelector('.entry-screen')).rowGap,
  };
}

async function openLanding(browser, url, size) {
  const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto(`${url}/`, { waitUntil: 'networkidle' });
  await page.locator('.entry-credit').waitFor();
  await page.evaluate(() => document.fonts.ready);
  return { context, page };
}

testHarnessNeverOrphansViteOnMissingBrowser();

test('the landing fits one screen with nothing to scroll at the in-browser phone sizes', async (t) => {
  await withViteAndBrowser({}, async ({ url, browser }) => {
    for (const size of SIZES) {
      await t.test(`landing at ${size.name}`, async () => {
        const { context, page } = await openLanding(browser, url, size);
        try {
          const m = await page.evaluate(measureLanding);
          assert.ok(m.scrollHeight <= m.innerHeight + 1, `${size.name}: the landing scrolls (page ${m.scrollHeight} vs ${m.innerHeight} visible)`);
          const outside = m.required.filter((item) => item.top < 0 || item.bottom > m.innerHeight + 0.5);
          assert.deepEqual(outside, [], `${size.name}: these sit outside the first screen: ${JSON.stringify(outside)}`);
          assert.equal(m.buttons.length, 3, `${size.name}: all three ways to play render`);
          for (const button of m.buttons) {
            assert.ok(button.height >= 44, `${size.name}: "${button.label}" is ${button.height}px tall, under the 44px touch target`);
          }
          if (UNCHANGED.has(size.name)) {
            const widthOnly = Math.min(230, Math.max(90, m.innerWidth * 0.3));
            assert.ok(Math.abs(m.wordmarkSize - widthOnly) < 0.5, `${size.name}: the wordmark keeps its width-only size (${m.wordmarkSize} vs ${widthOnly})`);
            assert.equal(m.columnGap, '32px', `${size.name}: the landing keeps its 32px column rhythm`);
          }
        } finally {
          await context.close();
        }
      });
    }
  });
});

test('the look sheet fits the shortest in-browser phone with Done in reach', async () => {
  await withViteAndBrowser({}, async ({ url, browser }) => {
    const size = SIZES[0];
    const { context, page } = await openLanding(browser, url, size);
    try {
      await page.click('[data-role="entry-look-toggle"]');
      await page.locator('.entry-look-sheet__done').waitFor();
      const sheet = await page.evaluate(() => {
        const panel = document.querySelector('.entry-look-sheet__panel');
        const done = document.querySelector('.entry-look-sheet__done').getBoundingClientRect();
        const options = [...document.querySelectorAll('.entry-look-option')].map((option) => option.getBoundingClientRect());
        return {
          innerHeight,
          panelOverflow: panel.scrollHeight - panel.clientHeight,
          doneTop: done.top,
          doneBottom: done.bottom,
          doneHeight: done.height,
          optionsTop: Math.min(...options.map((rect) => rect.top)),
          optionsBottom: Math.max(...options.map((rect) => rect.bottom)),
        };
      });
      assert.ok(sheet.panelOverflow <= 1, `look sheet at ${size.name} hides ${sheet.panelOverflow}px`);
      assert.ok(sheet.optionsTop >= 0 && sheet.optionsBottom <= sheet.innerHeight, `look sheet at ${size.name}: every look is on screen ${JSON.stringify(sheet)}`);
      assert.ok(sheet.doneTop >= 0 && sheet.doneBottom <= sheet.innerHeight, `look sheet at ${size.name}: Done is on screen ${JSON.stringify(sheet)}`);
      assert.ok(sheet.doneHeight >= 44, `look sheet at ${size.name}: Done is ${sheet.doneHeight}px tall`);
    } finally {
      await context.close();
    }
  });
});

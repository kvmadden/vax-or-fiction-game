import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const css = fs.readFileSync(new URL('../../src/styles/solo.css', import.meta.url), 'utf8');
const desktop = css.slice(css.indexOf('/* #69 A5: solo at a desktop width'));

test('solo desktop stage uses the available width without changing the phone layout', () => {
  assert.ok(desktop.startsWith('/* #69 A5'), 'A5 desktop rules exist');
  assert.match(desktop, /@media \(min-width: 1200px\)/);
  assert.match(desktop, /\.phone-live-shell\.solo-shell\.phone-shell \.phone-app-content > :is\(\.phone-vote-surface, \.phone-reveal-surface, \.solo-closing\)/);
  assert.match(desktop, /max-width: 1120px !important/);
  assert.match(desktop, /grid-template-columns: minmax\(0, 5fr\) minmax\(0, 7fr\)/);
  assert.doesNotMatch(desktop, /\.room-frame/);
});

test('solo desktop recap keeps takeaways beside the score and accommodates a perfect round', () => {
  assert.match(desktop, /\.solo-closing__takeaways\s*\{\s*grid-column: 2;\s*grid-row: 1 \/ span 2;/);
  assert.match(desktop, /\.solo-closing:not\(:has\(\.solo-closing__takeaways\)\) \.solo-closing__stats\s*\{\s*grid-column: 2;\s*grid-row: 1;/);
  assert.match(desktop, /min-height: min\(70dvh, 630px\) !important/);
});

test('tall desktop questions are centered while small screens retain normal flow', () => {
  assert.match(desktop, /@media \(min-height: 800px\)/);
  assert.match(desktop, /\.phone-vote-surface\s*\{\s*min-height: min\(70dvh, 630px\) !important;\s*align-content: center;\s*align-items: center;/);
  assert.match(desktop, /\.phone-vote-stem\s*\{\s*text-wrap: pretty;/);
});

test('desktop solo reveals keep the takeaway and its source below the verdict, never in the same grid cell', () => {
  // The combined reveal inherits both result and explanation selectors.
  // An explicit row prevents dense auto-placement and future phone-only reordering
  // from colliding with the verdict, which spans rows 1 and 2.
  const wideLayout = css.slice(css.indexOf('/* On a wide screen the statement keeps'), css.indexOf('/* The result line on the left'));
  const rule = wideLayout.match(/\.phone-live-shell\.solo-shell\.phone-shell \.phone-combined-screen > \.phone-takeaway-card \{([^}]*)\}/)?.[1];
  assert.ok(rule, 'combined desktop reveal pins the takeaway in its own grid cell');
  assert.match(rule, /grid-column:\s*2;/);
  assert.match(rule, /grid-row:\s*3;/);
  assert.match(wideLayout, /@media \(min-width: 900px\)/);
});

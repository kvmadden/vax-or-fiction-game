import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const css = fs.readFileSync(new URL('../../src/styles/solo.css', import.meta.url), 'utf8');

test('only the compact solo topic picker fades cards below the fixed header', () => {
  const start = css.indexOf('/* The phone header is outside the scrolling topic picker.');
  const end = css.indexOf('/* The solo topic list ', start);
  assert.ok(start >= 0, 'topic scroll edge styling exists');
  // Keep this treatment on the phone picker alone. The reveal must not fade
  // any verdict, takeaway, source or Next control when a small screen scrolls.
  const edge = css.slice(start, end > start ? end : start + 900);
  assert.match(edge, /@media \(max-width: 767px\)/);
  assert.match(edge, /\.phone-app-content:has\(> \.solo-topics\)/);
  assert.match(edge, /-webkit-mask-image: linear-gradient\(to bottom, transparent, black 16px\)/);
  assert.match(edge, /mask-image: linear-gradient\(to bottom, transparent, black 16px\)/);
  assert.doesNotMatch(edge, /\.phone-reveal-surface|\.phone-takeaway-card|\.phone-vote-surface/);
});

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path: string) => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
const css = read('src/styles/solo.css');
const reveal = read('src/phone/PhoneReveal.tsx');
const phone = read('src/phone/PhoneSuite.tsx');
const solo = read('src/solo/SoloSuite.tsx');
const dots = read('src/solo/SoloRunDots.tsx');

test('binary solo reveals land once and reduce motion to a 150ms fade', () => {
  assert.match(css, /solo-vax-beam-land 600ms[^;]*both/);
  assert.match(css, /solo-fiction-beam-land 600ms[^;]*both/);
  assert.match(css, /solo-beam-still-fade 150ms ease-out both/);
  assert.match(css, /opacity: 0\.35/);
});

test('round dots take the actual question outcomes and include unanswered ones', () => {
  assert.match(solo, /const roundOutcomes = soloOutcomes\(state\)/);
  assert.match(solo, /soloOutcomes=\{roundOutcomes\}/);
  assert.match(phone, /soloProgressOutcomes=\{solo \? soloOutcomes : undefined\}/);
  assert.doesNotMatch(phone, /from ['"]\.\.\/store\/game-store['"]/, 'phone code must not load the private game store');
  assert.match(reveal, /<SoloRunDots outcomes=\{soloProgressOutcomes\}/);
  assert.match(dots, /outcomes\.map\(/);
  assert.match(dots, /'upcoming'/);
});

test('all solo finales lead with a teal number rather than changing the score', () => {
  for (const path of ['src/phone/PhoneClosing.tsx', 'src/solo/pace/SoloPaceRecap.tsx']) {
    assert.match(read(path), /solo-closing__score-number/);
    assert.match(read(path), /solo-closing__score-context/);
    assert.match(read(path), /aria-label=\{(?:attendee|recap)\.answered > 0 \? /, 'screen readers hear the whole score with word boundaries');
  }
  assert.match(css, /\.solo-closing__score-number[\s\S]*?color: var\(--color-vax\)/);
});

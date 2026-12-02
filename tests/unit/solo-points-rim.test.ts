import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const solo = readFileSync(new URL('../../src/styles/solo.css', import.meta.url), 'utf8');

test('answer points have at least a four-pixel vertical rim on every outcome', () => {
  const scorePill = solo.match(/\.solo-points\s*\{([^}]*)\}/);
  assert.ok(scorePill, 'The answer score pill must remain styled');
  assert.match(
    scorePill[1],
    /padding:\s*var\(--kit-space-4\)\s+var\(--kit-space-8\);/,
    'Use the shared four-pixel vertical and eight-pixel horizontal padding tokens',
  );
  for (const sign of ['minus', 'none']) {
    const variant = solo.match(new RegExp(`\\.solo-points\\[data-sign=['"]${sign}['"]\\]\\s*\\{([^}]*)\\}`));
    assert.ok(variant, `The ${sign} score state must remain styled`);
    assert.doesNotMatch(variant[1], /padding\s*:/, 'Score variants must preserve the shared rim');
  }
});

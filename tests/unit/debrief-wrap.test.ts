import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const css = readFileSync(new URL('../../src/debrief/debrief.css', import.meta.url), 'utf8');

test('debrief chart caption and privacy note avoid single-word final lines', () => {
  // Static guard only. Exact phone screenshots must confirm the actual wrapping.
  for (const selector of ['.debrief-glance figcaption', '.debrief-privacy']) {
    const rule = css.split(`${selector} {`)[1]?.split('}')[0];
    assert.ok(rule, `${selector} has a dedicated text rule`);
    assert.match(rule, /text-wrap:\s*pretty;/, `${selector} balances narrow-width line endings`);
  }
});

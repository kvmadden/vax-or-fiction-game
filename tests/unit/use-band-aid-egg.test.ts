import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PEEL_MS, useBandAidEgg } from '../../src/eggs/band-aid/useBandAidEgg.tsx';

function EggProbe({ enabled }: { enabled: boolean }) {
  const { rootProps, bandAid, target } = useBandAidEgg(enabled);
  return React.createElement('div', rootProps, React.createElement('svg', null, bandAid), target);
}

const renderEgg = (enabled: boolean) =>
  renderToStaticMarkup(React.createElement(EggProbe, { enabled }));

test('a disabled egg adds no attributes, decoration or tap target', () => {
  assert.equal(renderEgg(false), '<div><svg></svg></div>');
});

test('an enabled egg starts off and does not expose a tap target before styles load', () => {
  assert.equal(renderEgg(true), '<div data-band-aid-egg="off"><svg></svg></div>');
});

test('the hook keeps the peeling decoration mounted for the CSS animation duration', () => {
  const css = readFileSync(new URL('../../src/eggs/band-aid/band-aid-egg.css', import.meta.url), 'utf8');
  const duration = css.match(/animation:\s*band-aid-peel\s+(\d+)ms\b/);
  assert.ok(duration, 'the peeling animation declares a duration in milliseconds');
  assert.equal(PEEL_MS, Number(duration[1]));
  assert.equal(PEEL_MS, 420);
});

// The mounted hook's five-tap sequence, failed CSS request, reduced motion and
// animated removal are exercised with real clicks in tests/integration/solo-play.test.mjs.

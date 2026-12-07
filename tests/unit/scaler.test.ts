import assert from 'node:assert/strict';
import test from 'node:test';
import type { FormatId } from '../../src/data/types';
import { formatDefinitions } from '../../src/design/theme';
import { computeScale } from '../../src/engine/scaler';

const widescreen = formatDefinitions.widescreen;
const square = formatDefinitions.square;
const portrait = formatDefinitions.portrait;

test('an exact canvas scales to 1, and the smaller axis wins when the window is not the canvas', () => {
  assert.equal(computeScale(widescreen.width, widescreen.height, 'widescreen'), 1);
  assert.equal(computeScale(square.width, square.height, 'square'), 1);
  assert.equal(computeScale(portrait.width, portrait.height, 'portrait'), 1);

  assert.equal(computeScale(widescreen.width / 2, widescreen.height, 'widescreen'), 0.5);

  const heightBound = computeScale(800, 300, 'widescreen');
  assert.equal(heightBound, 300 / widescreen.height);
  assert.ok(heightBound < 800 / widescreen.width);

  assert.equal(computeScale(800, 450, 'widescreen'), 0.5, 'equal axis scales stay on that shared scale');
  assert.equal(computeScale(3200, 1800, 'widescreen'), 2);

  assert.equal(computeScale(portrait.width / 2, portrait.height, 'portrait'), 0.5);
  assert.equal(computeScale(portrait.width, portrait.height / 2, 'portrait'), 0.5);
  assert.equal(computeScale(square.width / 2, square.height * 2, 'square'), 0.5);
});

test('a non-positive window returns 1, and a tiny positive window still scales', () => {
  assert.equal(computeScale(0, widescreen.height), 1);
  assert.equal(computeScale(widescreen.width, 0), 1);
  assert.equal(computeScale(0, 0), 1);
  assert.equal(computeScale(-10, widescreen.height), 1);
  assert.equal(computeScale(widescreen.width, -1), 1);
  assert.equal(computeScale(-4, -8, 'portrait'), 1);

  assert.equal(computeScale(0.1, widescreen.height, 'widescreen'), 0.1 / widescreen.width);
});

test('the default format is widescreen, and an unknown format falls back to it', () => {
  assert.equal(computeScale(800, 300), computeScale(800, 300, 'widescreen'));
  assert.notEqual(computeScale(800, 300), computeScale(800, 300, 'square'));
  assert.equal(computeScale(800, 300, 'nope' as FormatId), computeScale(800, 300, 'widescreen'));
  assert.equal(computeScale(widescreen.width, widescreen.height, 'nope' as FormatId), 1);
});

// Verified this session: computeScale(NaN, 100) and computeScale(100, NaN) return
// NaN, and computeScale(Infinity, Infinity) returns Infinity. The <= 0 guard does
// not treat those sizes as unusable, so the stage can receive a scale that is not
// a finite CSS transform. A single Infinity axis still resolves to the finite axis.
test.todo('a NaN viewport, or Infinity on both axes, returns the same safe scale as a zero viewport');

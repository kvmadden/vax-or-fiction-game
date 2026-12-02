import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import Sticker, { PerfectRoundSticker } from '../../src/eggs/perfect-round/PerfectRoundSticker.tsx';

const renderSticker = () => renderToStaticMarkup(React.createElement(PerfectRoundSticker));

test('the sticker is a named, non-interactive image with room for its die-cut edge', () => {
  assert.equal(Sticker, PerfectRoundSticker);
  const html = renderSticker();
  assert.match(html, /^<svg\b[^>]*class="perfect-sticker"/);
  assert.match(html, /viewBox="7 5 114 114"/);
  assert.match(html, /role="img"/);
  assert.match(html, /aria-label="Perfect round sticker"/);
  assert.match(html, /focusable="false"/);
  assert.doesNotMatch(html, /tabindex=|role="button"/i);
  assert.match(html, />PERFECT<\/text>/);
  assert.match(html, />ROUND<\/text>/);
});

test('the seal keeps its scalloped border and face, clipped body and folded flap', () => {
  const html = renderSticker();
  const path = (part: string) =>
    html.match(new RegExp('class="perfect-sticker__' + part + '" d="([^"]+)"'))?.[1];
  const border = path('border');
  const face = path('face');
  const flap = path('flap');
  assert.ok(border && face && flap);
  for (const outline of [border, face]) {
    assert.match(outline, /^M.*Z$/);
    assert.equal((outline.match(/Q/g) ?? []).length, 16);
    assert.doesNotMatch(outline, /NaN|Infinity/);
  }
  assert.notEqual(border, face, 'the face is inset from the die-cut border');
  assert.match(flap, /^M.*L.*Z$/);
  assert.doesNotMatch(flap, /NaN|Infinity/);
  assert.equal(path('flap-shadow'), flap, 'the shadow follows the lifted edge');
  assert.match(html, /clip-path="url\(#[^)]+-stuck\)"/);
  assert.match(html, /class="perfect-sticker__badge-check"/);
  assert.doesNotMatch(html, /<image\b|#[0-9a-f]{3,8}\b|rgba?\(/i);
});

test('two stickers each resolve every SVG paint, clip and filter reference locally', () => {
  const html = renderToStaticMarkup(React.createElement(React.Fragment, null,
    React.createElement(PerfectRoundSticker), React.createElement(PerfectRoundSticker)));
  const copies = [...html.matchAll(/<svg\b[\s\S]*?<\/svg>/g)].map(match => match[0]);
  assert.equal(copies.length, 2);
  const allIds = new Set<string>();
  for (const copy of copies) {
    const ids = [...copy.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]!);
    const references = [...copy.matchAll(/url\(#([^)]+)\)/g)].map(match => match[1]!);
    assert.equal(ids.length, 4, 'two gradients, one filter and one clip');
    assert.deepEqual(new Set(references), new Set(ids), 'each definition is used within this sticker');
    for (const id of ids) {
      assert.match(id, /^[a-zA-Z0-9_-]+$/);
      assert.ok(!allIds.has(id), 'no SVG id is reused by a second sticker');
      allIds.add(id);
    }
  }
});

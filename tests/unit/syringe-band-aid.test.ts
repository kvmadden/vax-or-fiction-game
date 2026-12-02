import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import SyringeBandAid, { SyringeBandAid as NamedSyringeBandAid } from "../../src/eggs/band-aid/SyringeBandAid.tsx";

const renderBandAid = (phase: "on" | "peeling") =>
  renderToStaticMarkup(
    React.createElement("svg", null, React.createElement(NamedSyringeBandAid, { phase })),
  );

test("the band-aid renders as a positioned, decorative SVG inside the syringe", () => {
  assert.equal(SyringeBandAid, NamedSyringeBandAid, "default and named exports are the same component");
  const html = renderBandAid("on");

  assert.match(html, /^<svg><svg\b/, "the strip nests inside the syringe SVG");
  assert.match(html, /data-role="syringe-band-aid"/);
  assert.match(html, /class="syringe-band-aid"/);
  assert.match(html, /data-phase="on"/);
  assert.match(html, /viewBox="0 0 120 44"/);
  assert.match(html, /x="-20"/);
  assert.match(html, /width="110"/);
  assert.match(html, /aria-hidden="true"/);
  assert.match(html, /focusable="false"/);
  assert.doesNotMatch(html, /tabindex=|role="button"/i, "the decoration must not be an interactive control");
});

test("peeling changes only the phase marker, preserving the strip's geometry and artwork", () => {
  const on = renderBandAid("on");
  const peeling = renderBandAid("peeling");

  assert.match(peeling, /data-phase="peeling"/);
  assert.doesNotMatch(peeling, /data-phase="on"/);
  assert.equal(
    peeling.replace('data-phase="peeling"', 'data-phase="on"'),
    on,
    "the CSS phase can animate without swapping the SVG or shifting it",
  );
});

test("the gold strip retains its layered pad and six fabric checks without text or inline colors", () => {
  const html = renderBandAid("on");

  assert.equal((html.match(/<rect\b/g) ?? []).length, 5, "shadow, body, sheen, pad and shade");
  assert.equal((html.match(/class="syringe-band-aid__check"/g) ?? []).length, 6);
  assert.equal((html.match(/<path\b/g) ?? []).length, 6, "only the fabric checks are paths");
  for (const part of ["shadow", "body", "sheen", "pad", "pad-shade"]) {
    assert.match(html, new RegExp('class="syringe-band-aid__' + part + '"'));
  }
  assert.ok(
    html.indexOf('syringe-band-aid__shadow') < html.indexOf('syringe-band-aid__body') &&
      html.indexOf('syringe-band-aid__body') < html.indexOf('syringe-band-aid__pad'),
    "the shadow stays behind the strip and pad",
  );
  assert.doesNotMatch(html, /<(?:text|image)\b|style=|fill=|stroke=/i, "the artwork uses CSS tokens, not text or inline paint");
});

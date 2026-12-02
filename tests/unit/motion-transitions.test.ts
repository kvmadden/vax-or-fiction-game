// Motion pass (2026-11-12): solo steps are view transitions where the browser has them, a plain update where it does not or
// where the viewer asks for reduced motion, and every move stays in the 200 to 350ms band. These pin each so a later change
// that drops one fails here instead of only looking worse on a phone.
import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { withViewTransition, inViewTransition } from '../../src/ui/view-transition.ts';

const g = globalThis as Record<string, unknown>;

function fakeDom({ api, reduce = false }: { api: boolean; reduce?: boolean }) {
  const dataset: Record<string, string> = {};
  const calls: string[] = [];
  let finish: () => void = () => {};
  let done: Promise<void> = Promise.resolve();
  const doc: Record<string, unknown> = { documentElement: { dataset } };
  if (api) {
    doc.startViewTransition = (update: () => void | Promise<void>) => {
      calls.push(`start:${dataset.vt}`);
      const finished = new Promise<void>((resolve) => { finish = resolve; });
      done = Promise.resolve().then(update).then(() => { calls.push('updated'); });
      return { finished };
    };
  }
  g.document = doc;
  g.window = { matchMedia: () => ({ matches: reduce }) };
  return { dataset, calls, finish: () => finish(), updated: () => done };
}

afterEach(() => {
  delete g.document;
  delete g.window;
});

describe('motion pass: solo steps as view transitions', () => {
  it('runs the update at once, with no marker, where the browser has no view transitions', () => {
    const dom = fakeDom({ api: false });
    let ran = 0;
    withViewTransition(() => { ran += 1; });
    assert.equal(ran, 1);
    assert.equal(dom.dataset.vt, undefined);
  });

  it('runs the update at once, with no transition, for a viewer who asks for reduced motion', () => {
    const dom = fakeDom({ api: true, reduce: true });
    let ran = 0;
    withViewTransition(() => { ran += 1; });
    assert.equal(ran, 1);
    assert.deepEqual(dom.calls, []);
  });

  it('marks the direction while the transition runs, so the screen entrance stands down, and clears it after', async () => {
    const dom = fakeDom({ api: true });
    let seen: boolean | null = null;
    withViewTransition(() => { seen = inViewTransition(); }, 'back');
    assert.deepEqual(dom.calls, ['start:back']);
    await dom.updated();
    assert.equal(seen, true);
    dom.finish();
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(dom.dataset.vt, undefined);
  });
});

describe('motion pass: the stylesheet', () => {
  const css = fs.readFileSync(path.resolve(import.meta.dirname, '../../src/styles/view-transitions.css'), 'utf8');

  it('keeps cross-document view transitions off, and turns every move off for reduced motion', () => {
    assert.doesNotMatch(css.replace(/\/\*[\s\S]*?\*\//g, ''), /@view-transition/, 'a cross-document transition stalled rAF on the next page in Chromium for Testing');
    assert.match(css, /prefers-reduced-motion: reduce\)[\s\S]*vof-page-in #root[\s\S]*animation:\s*none !important/);
  });

  it('keeps every move between 200 and 350ms', () => {
    const durations = [...css.matchAll(/--vt-[a-z-]+-ms:\s*(\d+)ms/g)].map((match) => Number(match[1]));
    assert.ok(durations.length >= 3, 'reads its own durations');
    for (const ms of durations) assert.ok(ms >= 200 && ms <= 350, `${ms}ms`);
  });

  it('names shared elements only inside solo play, only while a step moves, so no other page can collide', () => {
    for (const match of css.matchAll(/^([^\n{]*)\{\s*view-transition-name:/gm)) {
      assert.match(match[1], /^:root\[data-vt\] \.solo-shell /, match[1]);
    }
  });
});

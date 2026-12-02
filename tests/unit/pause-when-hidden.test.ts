// Effects rest while the page is hidden (2026-11-12): the root carries data-page-hidden exactly while the page is hidden,
// and the stylesheet pauses every animation under it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import { pauseEffectsWhenHidden } from '../../src/ui/pause-when-hidden';

function fakeDocument(state: 'visible' | 'hidden') {
  const listeners = new Set<() => void>();
  const doc = {
    visibilityState: state,
    documentElement: { dataset: {} as Record<string, string> },
    addEventListener: (_: string, fn: () => void) => listeners.add(fn),
    removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
  };
  return { doc, fire: (next: 'visible' | 'hidden') => { doc.visibilityState = next; listeners.forEach((fn) => fn()); }, listeners };
}

test('the root is marked while the page is hidden and unmarked when it comes back', () => {
  const { doc, fire, listeners } = fakeDocument('visible');
  const stop = pauseEffectsWhenHidden(doc as unknown as Document);
  assert.equal('pageHidden' in doc.documentElement.dataset, false, 'a visible page is not marked');
  fire('hidden');
  assert.equal('pageHidden' in doc.documentElement.dataset, true, 'a hidden page is marked');
  fire('visible');
  assert.equal('pageHidden' in doc.documentElement.dataset, false, 'and unmarked when it returns');
  stop();
  assert.equal(listeners.size, 0, 'stopping removes the listener');
});

test('a page that loads hidden starts marked, and the stylesheet pauses every animation under the mark', () => {
  const { doc } = fakeDocument('hidden');
  pauseEffectsWhenHidden(doc as unknown as Document);
  assert.equal('pageHidden' in doc.documentElement.dataset, true);
  const css = readFileSync(resolve(import.meta.dirname, '../../src/styles/effects.css'), 'utf8');
  assert.match(css, /:root\[data-page-hidden\] \*[\s\S]*animation-play-state: paused !important/);
  const app = readFileSync(resolve(import.meta.dirname, '../../src/App.tsx'), 'utf8');
  assert.match(app, /pauseEffectsWhenHidden\(\);/, 'the app turns it on');
  assert.match(app, /import '\.\/styles\/effects\.css';/, 'and loads the stylesheet');
});

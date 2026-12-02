import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const css = fs.readFileSync(new URL('../../src/styles/solo.css', import.meta.url), 'utf8');
const desktop = css.slice(css.indexOf('/* #69 A6: the topic picker'));

test('desktop topics use the 1120px solo stage without changing phone and tablet', () => {
  assert.ok(desktop.startsWith('/* #69 A6'), 'desktop picker rules are present');
  assert.ok(desktop.includes('@media (min-width: 1200px)'), 'desktop rule excludes phone and tablet');
  assert.ok(desktop.includes('.phone-app-content > .solo-topics'), 'only the picker receives the wider stage');
  assert.ok(desktop.includes('max-width: 1120px !important'), 'the wider stage overrides the shared 640px cap');
  assert.ok(desktop.includes('grid-template-columns: minmax(0, 7fr) minmax(0, 5fr)'), 'the two groups sit side by side');
});

test('desktop topic choices remain individually reachable and can scroll', () => {
  assert.ok(desktop.includes('grid-template-columns: repeat(2, minmax(0, 1fr))'), 'vaccine choices form a two-column grid');
  assert.ok(desktop.includes('.solo-topics__group:last-child .solo-topic-list__list'), 'practice topics get their own single column');
  assert.ok(desktop.includes('min-height: 88px'), 'each card remains a generous target');
  assert.ok(desktop.includes('content: none'), 'list dividers do not split the independent cards');
  const live = fs.readFileSync(new URL('../../src/styles/phone-live.css', import.meta.url), 'utf8');
  assert.ok(live.includes('overflow-y: auto !important'), 'the shared content well scrolls');
  assert.ok(!desktop.includes('overflow-y: hidden'), 'desktop rows never hide overflow');
});


test('solo topic picker labels its return link Home without banned Back to wording', () => {
  const picker = fs.readFileSync(new URL('../../src/solo/SoloTopics.tsx', import.meta.url), 'utf8');
  assert.match(picker, /<a className="solo-topics__back" href="\/">Home<\/a>/);
  assert.doesNotMatch(picker, /Back to the start/);
});

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const reveal = readFileSync(new URL('../../src/phone/PhoneReveal.tsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('../../src/styles/solo.css', import.meta.url), 'utf8');
const fit = readFileSync(new URL('../../src/solo/solo-fit.ts', import.meta.url), 'utf8');
const fitter = readFileSync(new URL('../../src/solo/SoloFit.tsx', import.meta.url), 'utf8');

test('compact solo reveals preserve a direct source link beside the takeaway', () => {
  assert.match(reveal, /const primarySource = reveal\.citations\.find\(\(citation\) => citation\.url\) \?\? reveal\.citations\[0\]/);
  assert.match(reveal, /\{solo && primarySource \? <div className="solo-fit-source"/);
  assert.match(reveal, /<a href=\{primarySource\.url\} target="_blank" rel="noreferrer">\{primarySource\.label\}<\/a>/);
  assert.match(reveal, /<SoloMore title="Takeaway">/);
  assert.match(reveal, /\{citations\}/);
});

test('the compact source is only shown when longer content has been folded', () => {
  assert.match(css, /\.phone-live-shell\.solo-shell \.solo-fit-source \{\s*display: none;/);
  assert.match(css, /\.solo-fit\[data-fit-more\] \.solo-fit-source \{\s*display: flex;/);
  assert.match(css, /\.solo-fit-source a \{[\s\S]*?min-height: var\(--kit-touch\);/);
  assert.match(css, /\.solo-fit-source a \{[\s\S]*?min-width: var\(--kit-touch\);/);
  assert.match(css, /\.phone-takeaway-card > \.solo-fit-source \{[\s\S]*?flex: 1 1 12rem;\s*min-width: min\(100%, 12rem\);/);
  assert.match(css, /\.phone-takeaway-card > \.phone-takeaway-heading \{\s*order: 1;\s*flex: 1 1 auto;/);
  assert.match(css, /\.phone-takeaway-card > \.solo-more-button \{[\s\S]*?order: 2;\s*flex: 0 0 auto;/);
  assert.match(css, /\.solo-fit\[data-fit-more\] \[data-fit-more-item\] \{\s*display: none !important;/);
});

test('only overflowing solo reveals move the takeaway and source ahead of the long verdict', () => {
  const revealSteps = fit.split('export const REVEAL_FIT_STEPS')[1]!.split('];')[0]!;
  assert.match(revealSteps, /tight: true, priority: true/);
  assert.match(fit, /if \(step\.priority\) node\.dataset\.fitPriority = 'true'/);
  assert.match(fit, /else delete node\.dataset\.fitPriority/);
  assert.match(css, /\.phone-reveal-surface\.solo-fit\[data-fit-priority\] > \.phone-takeaway-card \{\s*order: -1;/);
});

test('short solo reveals retain full-size text and keep the folded question accessible', () => {
  assert.match(fit, /REVEAL_FIT_STEPS: readonly FitStep\[\] = \[/);
  const revealSteps = fit.split('export const REVEAL_FIT_STEPS')[1]!.split('];')[0]!;
  assert.doesNotMatch(revealSteps, /zoom: 0\./);
  assert.match(fitter, /REVEAL_FIT_STEPS/);
  assert.match(css, /\.phone-reveal-surface\.solo-fit\[data-fit-essential\]:has\(\.solo-more-button\)/);
  assert.match(reveal, /className="solo-more-sheet__question"/);
  assert.match(reveal, /<h3>Question<\/h3>/);
});

test('short-phone progress dots reserve a row rather than covering the reveal', () => {
  const mobileDots = css.split('@media (max-width: 899.98px) {').slice(1)
    .find((section) => section.includes('.phone-combined-screen > .solo-run-dots {'));
  assert.ok(mobileDots, 'mobile reveal progress rule exists');
  assert.match(mobileDots, /\.phone-combined-screen > \.solo-run-dots \{\s*position: static;/,
    'progress is in flow, not over the reveal kicker or takeaway');
  assert.match(mobileDots, /flex: 0 0 12px;\s*height: 12px;/,
    'the fitting loop accounts for the reserved progress row');
  const baseMark = css.indexOf('.phone-live-shell.solo-shell .solo-run-dots__mark {');
  const mobileMark = css.lastIndexOf('.phone-live-shell.solo-shell .solo-run-dots__mark {');
  assert.ok(mobileMark > baseMark, 'the compact mark rule must follow its default size');
  assert.match(mobileDots, /\.solo-run-dots__mark \{\s*width: min\(100%, 12px\);/);
});

const more = readFileSync(new URL('../../src/solo/SoloMore.tsx', import.meta.url), 'utf8');

test('the compact solo More sheet keeps keyboard tabs inside its source details', () => {
  assert.match(more, /ref=\{panelRef\} tabIndex=\{-1\}/);
  assert.match(more, /if \(event\.key !== 'Tab'\) return/);
  assert.match(more, /panel\.querySelectorAll<HTMLElement>/);
  assert.match(more, /event\.shiftKey && \(document\.activeElement === first/);
  assert.match(more, /last\?\.focus\(\)/);
  assert.match(more, /first\?\.focus\(\)/);
});

test('Escape dismisses solo More and returns keyboard focus to the More button', () => {
  assert.match(more, /if \(event\.key === 'Escape'\) \{\s*event\.preventDefault\(\);\s*close\(\)/);
  assert.match(more, /const close = \(\) => \{[\s\S]*?setOpen\(false\);\s*triggerRef\.current\?\.focus\(\{ preventScroll: true \}\)/);
});

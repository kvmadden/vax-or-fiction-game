import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const footerCss = readFileSync(resolve('src/styles/site-pages.css'), 'utf8');
const stageCss = readFileSync(resolve('src/styles/opening-stage.css'), 'utf8');
const tokensCss = readFileSync(resolve('src/design/tokens.css'), 'utf8');

function rule(css: string, selector: string): string {
  const start = css.indexOf(`${selector} {`);
  assert.notEqual(start, -1, `Missing ${selector} style`);
  const end = css.indexOf('}', start);
  assert.notEqual(end, -1, `Unclosed ${selector} style`);
  return css.slice(start, end + 1);
}

test('home footer links and credit use readable type without shrinking touch targets', () => {
  const footer = rule(footerCss, '.entry-footer a');
  const credit = rule(footerCss, '.entry-credit');
  assert.match(tokensCss, /--kit-touch:\s*44px;/);
  assert.match(footer, /min-height:\s*var\(--kit-touch\);/);
  assert.match(footer, /display:\s*inline-flex;/);
  assert.match(footer, /color:\s*var\(--color-ink\);/, 'footer links use high-contrast primary text');
  assert.match(footer, /font-size:\s*14px;/, 'footer links remain legible');
  assert.match(credit, /color:\s*var\(--color-ink-muted\);/, 'the credit is subtler but no longer dim');
  assert.match(credit, /font-size:\s*14px;/, 'the credit stays readable');
});

test('home music button retains its size while the mute icon stays visible', () => {
  const audio = rule(stageCss, '.entry-audio-toggle');
  const icon = rule(stageCss, '.entry-audio-toggle svg');
  assert.match(audio, /width:\s*var\(--kit-space-48\);/);
  assert.match(audio, /height:\s*var\(--kit-space-48\);/);
  assert.match(audio, /min-width:\s*var\(--kit-touch\);/);
  assert.match(audio, /min-height:\s*var\(--kit-touch\);/);
  assert.match(audio, /color:\s*var\(--color-ink-muted\);/);
  assert.match(icon, /width:\s*var\(--kit-space-24\);/);
  assert.match(icon, /height:\s*var\(--kit-space-24\);/);
  assert.match(icon, /stroke-width:\s*2\.25;/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../../src/screens/site/site-page.css', import.meta.url), 'utf8');
const page = readFileSync(new URL('../../src/screens/site/SitePage.tsx', import.meta.url), 'utf8');
const entryCss = readFileSync(new URL('../../src/styles/site-pages.css', import.meta.url), 'utf8');

// The top-level rule only: an indented copy inside a media query (the phone grid) is an override, not the base rule.
function rule(selector: string, source = css): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, (c) => `\\${c}`);
  const start = source.search(new RegExp(`^${escaped} \\{`, 'm'));
  assert.notEqual(start, -1, `Missing ${selector}`);
  const end = source.indexOf('}', start);
  assert.notEqual(end, -1, `Unclosed ${selector}`);
  return source.slice(start, end + 1);
}

test('all five site-page labels stay whole while the nav may wrap between links', () => {
  const linkRule = rule('.site-page-nav-links a');
  const navRule = rule('.site-page-nav-links');

  assert.match(page, /SITE_NAV_LINKS\.map\(/);
  assert.match(linkRule, /white-space:\s*nowrap;/);
  assert.match(linkRule, /flex-shrink:\s*0;/);
  assert.match(linkRule, /min-height:\s*var\(--kit-touch\);/);
  assert.match(navRule, /flex-wrap:\s*wrap;/);
});

test('landing and site-page footer labels stay whole when rows wrap on phones', () => {
  for (const [source, linkSelector, containerSelector] of [
    [entryCss, '.entry-footer a', '.entry-footer'],
    [css, '.site-page-footer-links a', '.site-page-footer-links'],
  ] as const) {
    const link = rule(linkSelector, source);
    assert.match(link, /white-space:\s*nowrap;/);
    assert.match(link, /flex-shrink:\s*0;/);
    assert.match(link, /min-height:\s*var\(--kit-touch\);/);
    assert.match(rule(containerSelector, source), /flex-wrap:\s*wrap;/);
  }
});

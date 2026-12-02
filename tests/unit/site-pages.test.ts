// VOF-45: About, legal and credits, each a route linked from the entry screen's footer and from
// every page's own footer. The branded 404 is a static root 404.html (see
// tests/integration/static-404-routing.test.mjs for that one), not an in-app route: no in-app
// navigation ever constructs an unknown URL, so there is nothing for an in-app 404 to catch.
// Renders each page for real (no jsdom needed, the same renderToStaticMarkup pattern
// tests/unit/react-memo-propagation.test.ts already uses) and checks the routing wiring in
// App.tsx structurally, the same AST approach tests/unit/app-error-boundaries.test.ts uses for
// its own ErrorBoundary coverage check.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';

// TW-2 pattern (tests/unit/react-memo-propagation.test.ts): register the CSS-stub loader before
// any dynamic import of a component that imports its own stylesheet (SitePage.tsx, VOF-45 fix
// pass colocates site-page.css so it ships only in the site pages' own lazy chunks, not the
// game's entry bundle). Node's default --test-isolation is "process" (one child process per test
// file), so this affects only this file's own module graph, not the other unit test files
// npm test also runs.
register('./support/stub-css-loader.mjs', import.meta.url);

const { SITE_NAV_LINKS } = await import('../../src/screens/site/SitePage');
const { About } = await import('../../src/screens/site/About');
const { Disclaimer } = await import('../../src/screens/site/Disclaimer');
const { Privacy } = await import('../../src/screens/site/Privacy');
const { Terms } = await import('../../src/screens/site/Terms');
const { Credits } = await import('../../src/screens/site/Credits');
const { sourcedCitations } = await import('../../src/screens/site/credits-data');

const EXPECTED_H1: Array<[string, React.FC, RegExp]> = [
  ['About', About, /What Vax or Fiction is/],
  ['Disclaimer', Disclaimer, /Disclaimer/],
  ['Privacy', Privacy, /Privacy/],
  ['Terms', Terms, /Terms of use/],
  ['Credits', Credits, /Credits and sources/],
];

for (const [name, Component, heading] of EXPECTED_H1) {
  test(`${name} renders its own <h1> heading`, () => {
    const html = renderToStaticMarkup(React.createElement(Component));
    const match = html.match(/<h1[^>]*>(.*?)<\/h1>/s);
    assert.ok(match, `${name} must render an <h1>: ${html.slice(0, 200)}`);
    assert.match(match![1], heading, `${name}'s <h1> text must match the expected heading`);
  });
}

test('Credits starts with a source disclosure and keeps every cited item and link reachable', () => {
  const html = renderToStaticMarkup(React.createElement(Credits));
  const sources = sourcedCitations();
  assert.ok(sources.length > 8, 'the bundled deck should carry enough sources to require disclosure');
  assert.ok(html.includes('<details class="site-page-citations">'), 'the source list uses a native keyboard-accessible details disclosure, closed by default');
  assert.ok(html.includes('<summary class="site-page-citations-summary">'), 'the disclosure has a visible summary');
  assert.ok(html.includes(`Show all ${sources.length} sources`), 'the count follows the source data');
  assert.ok(html.includes('Hide sources'), 'the open state has an accurate label');
  assert.equal((html.match(/<li>/g) ?? []).length, sources.length, 'no source disappears from the disclosure');
  assert.equal((html.match(/<li><a href=/g) ?? []).length, sources.filter((source) => Boolean(source.url)).length, 'all cited source links are still rendered');
});

test('every legal/about/credits page keeps its Home action, five site links and named byline', () => {
  for (const [name, Component] of EXPECTED_H1) {
    const html = renderToStaticMarkup(React.createElement(Component));
    for (const link of SITE_NAV_LINKS) {
      assert.ok(html.includes(`href="${link.href}"`), `${name} footer must link ${link.href}`);
    }
    assert.match(html, /<a class="site-page-cta" href="\/">[\s\S]*?Home\s*<\/a>/, `${name} must offer a Home action linking to /`);
    assert.doesNotMatch(html, /Back to the game/, `${name} must follow the concise navigation wording`);
    assert.ok(html.includes('Made by Kevin Madden, PharmD.'), `${name} footer must carry the named byline (VOF-103: Kevin's name, still no employer or partner)`);
    assert.ok(!/CVS|kevinvmadden/i.test(html), `${name} must never name an employer or leak the admin email (VOF-103 now allows Kevin's name)`);
  }
});

test('About ends with only the named byline, no other attribution (VOF-103)', () => {
  const html = renderToStaticMarkup(React.createElement(About));
  assert.match(html, /<p>Vax or Fiction was made by Kevin Madden, a pharmacist \(PharmD\)\.<\/p>\s*<\/div>/s, 'About must end its body with exactly one sentence, no follow-on credit line');
});

test('Privacy states the placeholder contact and never implies the mailbox already works', () => {
  const html = renderToStaticMarkup(React.createElement(Privacy));
  assert.ok(html.includes('hello@vaxorfiction.com'), 'Privacy must show the placeholder address');
  assert.ok(/placeholder/i.test(html), 'Privacy must say the address is a placeholder, per the owner’s ruling');
});

test('only Privacy contact and help links get the expanded touch-target class', () => {
  const html = renderToStaticMarkup(React.createElement(Privacy));
  const taggedHrefs = [...html.matchAll(/<a class="site-page-touch-link" href="([^"]+)"/g)]
    .map((match) => match[1]);
  assert.deepEqual(taggedHrefs, ['mailto:hello@vaxorfiction.com', '/disclaimer']);

  for (const [name, Component] of EXPECTED_H1) {
    if (name === 'Privacy') continue;
    assert.doesNotMatch(
      renderToStaticMarkup(React.createElement(Component)),
      /class="site-page-touch-link"/,
      `${name} must keep its existing inline prose-link layout`,
    );
  }
  const css = readFileSync(path.resolve(process.cwd(), 'src/screens/site/site-page.css'), 'utf8');
  assert.match(css, /\.site-page-body a\.site-page-touch-link\s*\{/);
  assert.doesNotMatch(css, /\.site-page-body p a\s*\{/);
});

test('Privacy states the live recap-privacy facts: admin-only identity-checked reads, 30-day and 90-day deletion tied to the next save', () => {
  const html = renderToStaticMarkup(React.createElement(Privacy));
  assert.match(html, /30 days/, 'Privacy must state the 30-day recap window');
  assert.match(html, /90 days/, 'Privacy must state the 90-day session summary window');
  assert.match(html, /admin account/i, 'Privacy must say only the admin account can read saved recaps');
  assert.match(html, /signed-in|identity-checked/i, 'Privacy must say the admin read requires a signed-in, identity-checked request');
  assert.match(html, /nobody can list|no public lookup/i, 'Privacy must say the public connection can no longer list or read recaps');
  assert.match(html, /next time any game .* is saved|next saved game/i, 'Privacy must say deletion rides on the next save, not a schedule');
  assert.match(html, /if no games are played/i, 'Privacy must say plainly that nothing triggers deletion if no games are played');
});

test('Privacy states the live network-address, lazy-deletion and ack_history facts (fix pass)', () => {
  const html = renderToStaticMarkup(React.createElement(Privacy));
  assert.match(html, /IPv4|IPv6|network address/i, 'Privacy must state the host network address is stored (creating_network_key)');
  assert.match(html, /not.{0,20}cleared on a fixed schedule|not.{0,20}scheduled|no separate scheduled job/i, 'Privacy must say room deletion is not scheduled');
  assert.match(html, /next time anyone uses the relay|8 expired rooms/i, 'Privacy must describe the lazy, up-to-8-per-call deletion');
  assert.match(html, /128/, 'Privacy must state the 128-per-phone ack_history cap');
  assert.doesNotMatch(html, /order of minutes/i, 'Privacy must drop the old "on the order of minutes" framing');
});

test('Privacy lists every localStorage key by name and says none clear automatically', () => {
  const html = renderToStaticMarkup(React.createElement(Privacy));
  for (const key of ['vrc_device_id', 'vrc_audio_muted', 'vof-attendee-credential', 'vof-remote-device']) {
    assert.ok(html.includes(key), `Privacy must name the localStorage key ${key}`);
  }
  assert.match(html, /none of them clear themselves automatically|not cleared automatically/i, 'Privacy must say plainly these keys are not cleared automatically');
});

test('Privacy no longer carries the stale recap-migration marker comment, now that the migration has shipped', () => {
  const privacySource = readFileSync(path.resolve(process.cwd(), 'src/screens/site/Privacy.tsx'), 'utf8');
  assert.ok(
    !privacySource.includes('recap facts change with the recap privacy migration'),
    'Privacy.tsx must not carry the now-resolved recap-migration marker comment',
  );
});

test('Terms describes the automatic nickname filter, not a host-removal feature that does not exist', () => {
  const html = renderToStaticMarkup(React.createElement(Terms));
  assert.match(html, /automatic filter|filter/i, 'Terms must describe the automatic nickname filter');
  assert.doesNotMatch(html, /host may remove/i, 'Terms must not claim a host can remove a nickname or player, a feature that does not exist');
});

// App.tsx routing (structural, mirrors app-error-boundaries.test.ts's AST approach)
const appSource = readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
const ast = ts.createSourceFile('App.tsx', appSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);

test('App.tsx routes all five site pages by exact pathname to their own lazy-loaded component', () => {
  const expected: Record<string, string> = {
    '/about': 'About',
    '/disclaimer': 'Disclaimer',
    '/privacy': 'Privacy',
    '/terms': 'Terms',
    '/credits': 'Credits',
  };
  for (const [pathname, component] of Object.entries(expected)) {
    assert.match(appSource, new RegExp(`'${pathname}':\\s*${component}\\b`), `SITE_PAGES must map ${pathname} to ${component}`);
    assert.match(appSource, new RegExp(`const ${component} = lazy\\(\\(\\) => import\\('./screens/site/${component}'\\)\\)`), `${component} must be its own lazy import so it ships as its own chunk`);
  }
});

test('App.tsx no longer carries an in-app NotFound route (VOF-45 follow-up): the static root 404.html is the only 404 surface', () => {
  assert.doesNotMatch(appSource, /NotFound/, 'no in-app navigation constructs an unknown URL, so there is nothing for an in-app 404 to catch; root 404.html covers real unknown paths');
  assert.doesNotMatch(appSource, /KNOWN_APP_PATHS/);
});

test('App.tsx never names another site (fix pass)', () => {
  assert.doesNotMatch(appSource, /DJ KMad/);
});

test('every footer link (SITE_NAV_LINKS) actually resolves to a real SITE_PAGES route', () => {
  for (const link of SITE_NAV_LINKS) {
    assert.match(appSource, new RegExp(`'${link.href}':\\s*[A-Za-z]+`), `${link.href} (from the shared footer) must be a real SITE_PAGES route`);
  }
});

test('the five site-page routes render inside the shared ErrorBoundary, like every other route', () => {
  const covered = new Set<string>();
  const visit = (node: ts.Node, insideBoundary = false): void => {
    const tag = ts.isJsxElement(node) ? node.openingElement.tagName.getText(ast)
      : ts.isJsxSelfClosingElement(node) ? node.tagName.getText(ast) : null;
    if (insideBoundary && tag) covered.add(tag);
    ts.forEachChild(node, (child) => visit(child, insideBoundary || tag === 'ErrorBoundary'));
  };
  visit(ast);
  assert.ok(covered.has('SitePageComponent'), 'SitePageComponent must render inside the shared ErrorBoundary');
});

// The tablet should use its width deliberately without leaving a 1-link footer row.
// These guards test the intended CSS breakpoints, while the M1 check measures real pixels.
test('tablet home has three balanced actions, one-row navigation and a shorter height budget', () => {
  const entryCss = readFileSync(path.resolve(process.cwd(), 'src/styles/opening-stage.css'), 'utf8');
  const footerCss = readFileSync(path.resolve(process.cwd(), 'src/styles/site-pages.css'), 'utf8');
  assert.match(entryCss, /@media \(min-width: 720px\) and \(max-width: 899px\) \{[\s\S]*?\.entry-actions \{[\s\S]*?grid-template-columns: repeat\(3, minmax\(0, 1fr\)\)/);
  assert.match(entryCss, /@media \(min-width: 720px\) and \(max-width: 899px\) \{[\s\S]*?\.entry-actions \.entry-solo \{\s*grid-column: auto;/);
  assert.match(entryCss, /@media \(min-width: 601px\) and \(max-height: 800px\) \{[\s\S]*?gap: clamp\(var\(--kit-space-16\), 2vh, var\(--kit-space-24\)\)/);
  assert.match(footerCss, /@media \(min-width: 720px\) and \(max-width: 1199px\) \{[\s\S]*?\.entry-footer \{\s*flex-wrap: nowrap;/);
  // Links are now kept intact at every viewport, not only inside the tablet breakpoint.
  // The tablet-specific rule still prevents the row itself from wrapping.
  assert.match(footerCss, /^\.entry-footer a \{[^}]*white-space:\s*nowrap;/m);
  assert.match(footerCss, /^\.entry-footer a \{[^}]*flex-shrink:\s*0;/m);
});

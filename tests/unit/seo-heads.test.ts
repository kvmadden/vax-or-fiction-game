// SEO pass (2026-11-12): the route head data, the tags and files it renders to, the indexable switch, llms.txt and the
// preview image. The built pages themselves are checked by tests/integration/seo-built-heads.test.mjs after a build.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import { ROUTE_HEADS, SITE_ORIGIN, SITE_TAGLINE } from '../../src/seo/route-heads';
import {
  OG_IMAGE,
  indexableFromVercelConfig,
  renderHead,
  replaceHead,
  robotsContent,
  robotsTxt,
  routeOutputFile,
  sitemapXml,
  structuredData,
  themeColorFromTokens,
  webManifest,
} from '../../scripts/seo/head';

const root = path.resolve(import.meta.dirname, '../..');
const read = (file: string) => readFileSync(path.join(root, file), 'utf8');
const vercelText = read('vercel.json');
const themeColor = themeColorFromTokens(read('src/design/tokens.css'));
const publicRoutes = ROUTE_HEADS.filter((route) => route.public);

test('every route has its own title and description, short enough to show whole', () => {
  const paths = ROUTE_HEADS.map((route) => route.path);
  assert.equal(new Set(paths).size, paths.length, 'no route is listed twice');
  for (const field of ['title', 'description'] as const) {
    const values = ROUTE_HEADS.map((route) => route[field]);
    assert.equal(new Set(values).size, values.length, `every ${field} is unique`);
  }
  for (const route of ROUTE_HEADS) {
    assert.match(route.path, /^\/([a-z]+)?$/, `${route.path} is a bare path`);
    assert.ok(route.title.length <= 60, `${route.path} title fits a results line (${route.title.length})`);
    assert.ok(route.description.length >= 20 && route.description.length <= 160, `${route.path} description is 20 to 160 characters (${route.description.length})`);
    assert.match(route.title, /Vax or Fiction\?/, `${route.path} title names the game`);
  }
  // The public set is exactly the site pages, home and solo play. The room's own addresses stay out.
  assert.deepEqual(publicRoutes.map((route) => route.path).sort(), ['/', '/about', '/credits', '/disclaimer', '/play', '/privacy', '/terms']);
});

test('the route list covers every site page App.tsx routes, and every rewrite serves its own page', () => {
  const app = read('src/App.tsx');
  const block = app.slice(app.indexOf('const SITE_PAGES'), app.indexOf('const SITE_PAGES') + 400);
  const sitePages = [...block.matchAll(/'(\/[a-z-]+)':/g)].map((match) => match[1]);
  assert.ok(sitePages.length >= 5);
  for (const page of sitePages) assert.ok(ROUTE_HEADS.some((route) => route.path === page), `${page} has a head`);
  const rewrites = (JSON.parse(vercelText).rewrites ?? []) as Array<{ source: string; destination: string }>;
  for (const route of ROUTE_HEADS.filter((item) => item.path !== '/')) {
    const rewrite = rewrites.find((item) => item.source === route.path);
    assert.ok(rewrite, `vercel.json rewrites ${route.path}`);
    assert.equal(rewrite.destination, `/${routeOutputFile(route)}`, `${route.path} is served its own built page`);
  }
});

test('a rendered head carries the canonical, robots, Open Graph, Twitter and JSON-LD tags', () => {
  for (const route of ROUTE_HEADS) {
    const head = renderHead(route, { indexable: true, themeColor });
    const url = route.path === '/' ? `${SITE_ORIGIN}/` : `${SITE_ORIGIN}${route.path}`;
    assert.match(head, new RegExp(`<link rel="canonical" href="${url.replace(/[.?]/g, '\\$&')}" />`));
    assert.match(head, new RegExp(`<meta property="og:url" content="${url.replace(/[.?]/g, '\\$&')}" />`));
    for (const tag of ['og:title', 'og:description', 'og:image', 'og:image:width', 'og:image:height', 'og:image:alt', 'og:type', 'og:site_name']) {
      assert.match(head, new RegExp(`<meta property="${tag}" content="[^"]+" />`), `${route.path} has ${tag}`);
    }
    assert.match(head, /<meta name="twitter:card" content="summary_large_image" \/>/);
    assert.match(head, new RegExp(`<meta property="og:image" content="${SITE_ORIGIN.replace(/\./g, '\\.')}/og-image\\.jpg" />`), 'the image URL is absolute');
    assert.match(head, new RegExp(`<meta name="theme-color" content="${themeColor}" />`));
    const json = head.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)?.[1];
    assert.ok(json, `${route.path} has JSON-LD`);
    assert.doesNotMatch(json, /<\//, 'the JSON-LD can never close its own script element');
    const data = JSON.parse(json);
    assert.equal(data['@context'], 'https://schema.org');
    const types = data['@graph'].map((node: { '@type': string | string[] }) => [node['@type']].flat()).flat();
    for (const type of ['WebSite', 'VideoGame', 'WebApplication', 'Person', 'WebPage']) assert.ok(types.includes(type), `${route.path} graph has a ${type}`);
  }
});

test('structured data names the maker and only claims what the pages say', () => {
  const graph = structuredData(ROUTE_HEADS[0]!)['@graph'] as Array<Record<string, unknown>>;
  const person = graph.find((node) => node['@type'] === 'Person');
  assert.equal(person?.name, 'Kevin Madden');
  // The site's own wording names Kevin Madden, PharmD (VOF-103: About, every site page footer, the landing).
  assert.equal(person?.jobTitle, 'Pharmacist');
  assert.match(read('src/screens/site/About.tsx'), /made by Kevin Madden, a pharmacist/);
  const game = graph.find((node) => [node['@type']].flat().includes('VideoGame'));
  assert.equal(game?.slogan, SITE_TAGLINE);
  assert.match(read('src/screens/Entry.tsx'), /Talk it through\.<br \/>Let the evidence surprise you\./, 'the tagline is the landing page\'s own');
});

test('THE SWITCH: vercel.json\'s noindex header decides robots, sitemap and every page\'s robots tag', () => {
  // Today the site is noindex, so the build must match it.
  assert.equal(indexableFromVercelConfig(vercelText), false, 'vercel.json sends X-Robots-Tag noindex today');
  // Dropping the header entry is the one change that opens the site.
  const config = JSON.parse(vercelText);
  for (const rule of config.headers) rule.headers = rule.headers.filter((header: { key: string }) => header.key !== 'X-Robots-Tag');
  assert.equal(indexableFromVercelConfig(JSON.stringify(config)), true, 'without the header the site is indexable');

  assert.match(robotsTxt(false), /User-agent: \*\nDisallow: \/\n/);
  assert.doesNotMatch(robotsTxt(false), /Sitemap:/);
  assert.match(robotsTxt(true), /User-agent: \*\nAllow: \//);
  assert.match(robotsTxt(true), new RegExp(`Sitemap: ${SITE_ORIGIN.replace(/\./g, '\\.')}/sitemap\\.xml`));
  assert.doesNotMatch(robotsTxt(true), /Disallow: \/\n/);

  assert.equal([...sitemapXml(false).matchAll(/<loc>/g)].length, 0, 'a noindex site lists nothing');
  const locs = [...sitemapXml(true).matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
  assert.deepEqual(locs, publicRoutes.map((route) => (route.path === '/' ? `${SITE_ORIGIN}/` : `${SITE_ORIGIN}${route.path}`)));

  for (const route of ROUTE_HEADS) {
    assert.equal(robotsContent(route, false), 'noindex, nofollow');
    assert.equal(robotsContent(route, true), route.public ? 'index, follow, max-image-preview:large' : 'noindex, nofollow');
  }
});

test('replaceHead swaps only the marked block', () => {
  const home = renderHead(ROUTE_HEADS[0]!, { indexable: false, themeColor });
  const about = renderHead(ROUTE_HEADS.find((route) => route.path === '/about')!, { indexable: false, themeColor });
  const page = `<html><head><meta charset="UTF-8" />\n    ${home}\n  </head><body>same</body></html>`;
  const swapped = replaceHead(page, about);
  assert.ok(swapped.includes('<title>About · Vax or Fiction?</title>'));
  assert.ok(!swapped.includes(ROUTE_HEADS[0]!.title));
  assert.ok(swapped.endsWith('</head><body>same</body></html>'));
  assert.throws(() => replaceHead('<html></html>', about));
});

test('index.html asks for its head and keeps no hand-written copy of it', () => {
  const html = read('index.html');
  assert.match(html, /<!-- vof:seo-head -->/);
  assert.doesNotMatch(html, /<title>|og:title|twitter:card|name="description"/, 'the head comes only from src/seo/route-heads.ts');
});

test('the web manifest and icons use the stage navy and exist at their sizes', () => {
  const manifest = JSON.parse(webManifest(themeColor));
  assert.equal(manifest.theme_color, themeColor);
  assert.equal(manifest.display, 'browser', 'a home-screen launch still opens a normal tab');
  for (const icon of manifest.icons) {
    const png = PNG.sync.read(readFileSync(path.join(root, 'public', icon.src)));
    assert.equal(`${png.width}x${png.height}`, icon.sizes, `${icon.src} is ${icon.sizes}`);
  }
  const touch = PNG.sync.read(readFileSync(path.join(root, 'public/apple-touch-icon.png')));
  assert.deepEqual([touch.width, touch.height], [180, 180]);
  // Drawn edge to edge: the corner pixel is the opaque navy, never a transparent corner iOS would paint black.
  const hex = `#${[0, 1, 2].map((i) => touch.data[i]!.toString(16).padStart(2, '0')).join('')}`;
  assert.equal(touch.data[3], 255);
  assert.equal(hex, themeColor);
});

test('the preview image is the 1200 by 630 JPEG the tags promise, small enough for every chat app', () => {
  const jpeg = readFileSync(path.join(root, 'public', OG_IMAGE.path));
  assert.equal(OG_IMAGE.type, 'image/jpeg');
  assert.deepEqual([...jpeg.subarray(0, 3)], [0xff, 0xd8, 0xff], 'a real JPEG');
  // Walk the markers to the start-of-frame segment, which carries the height and width.
  let offset = 2;
  let size: [number, number] | null = null;
  while (offset < jpeg.length) {
    const marker = jpeg[offset + 1]!;
    const length = jpeg.readUInt16BE(offset + 2);
    if (marker >= 0xc0 && marker <= 0xc3) { size = [jpeg.readUInt16BE(offset + 7), jpeg.readUInt16BE(offset + 5)]; break; }
    offset += 2 + length;
  }
  assert.deepEqual(size, [OG_IMAGE.width, OG_IMAGE.height]);
  // WhatsApp skips link previews above about 300 KB.
  assert.ok(jpeg.length < 300_000, `${jpeg.length} bytes`);
  assert.match(renderHead(ROUTE_HEADS[0]!, { indexable: false, themeColor }), /<meta property="og:image:type" content="image\/jpeg" \/>/);
});

test('llms.txt describes the real site: every public page, the sources page and the disclaimer wording', () => {
  const llms = read('public/llms.txt');
  assert.match(llms, /^# Vax or Fiction\?\n\n> /, 'the llms.txt convention: an H1 name, then a one-paragraph summary');
  for (const route of publicRoutes) {
    const url = route.path === '/' ? `${SITE_ORIGIN}/` : `${SITE_ORIGIN}${route.path}`;
    assert.ok(llms.includes(`](${url})`), `llms.txt links ${url}`);
  }
  // The disclaimer paragraph is the Disclaimer page's own sentences, not a paraphrase.
  const disclaimer = read('src/screens/site/Disclaimer.tsx').replace(/\s+/g, ' ');
  for (const sentence of [
    'Nothing shown on screen, spoken by the host, or printed on a phone is medical advice, and none of it is a substitute for an actual clinician.',
    'For real guidance on vaccines, medications, or your own health, talk to your pharmacist or healthcare provider.',
  ]) {
    assert.ok(disclaimer.includes(sentence), `Disclaimer.tsx still says: ${sentence}`);
    assert.ok(llms.includes(sentence), `llms.txt says: ${sentence}`);
  }
  assert.match(llms, /CDC, ACIP, the FDA and the WHO/);
  assert.doesNotMatch(llms, /;|\u2014/, 'no semicolons or em dashes');
});

test('the route head copy carries no semicolons or em dashes', () => {
  for (const route of ROUTE_HEADS) assert.doesNotMatch(`${route.title} ${route.description}`, /;|\u2014/, route.path);
  assert.doesNotMatch(OG_IMAGE.alt, /;|\u2014/);
});

test('the preview card poses a short real myth from the deck, never its answer', async () => {
  const { OG_CLAIM } = await import('../../scripts/seo/og-claim');
  const { vaxOrFictionDeck } = await import('../../src/data/decks/vax-or-fiction');
  const q25 = vaxOrFictionDeck.questions.find((item) => item.id === 'q25') as unknown as { statements: string[]; mythIndex: number };
  assert.equal(OG_CLAIM.statement, q25.statements[q25.mythIndex], 'the myth of the deck\'s own question, word for word');
  const words = OG_CLAIM.statement.split(/\s+/).length;
  assert.ok(words >= 6 && words <= 9, `short enough to read in a thumbnail (${words} words)`);
  assert.equal(OG_CLAIM.topic, 'Flu');
  const card = read('scripts/seo/og-card.tsx');
  assert.doesNotMatch(card, /OG_CLAIM\.answer/, 'the card never shows the answer');
  assert.match(card, /WALKIN_JOIN_LINE/, 'the hook is the game\'s own walk-in line');
});

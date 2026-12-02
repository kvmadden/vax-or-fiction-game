// SEO pass (2026-11-12): run after `npm run build`. Every public route's built page carries its own title, description,
// canonical and Open Graph tags, the room's own addresses stay noindex, robots.txt and sitemap.xml follow the one switch
// in vercel.json, and every copy boots the same app as dist/index.html.
//   npm run build && node --import tsx --test tests/integration/seo-built-heads.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { ROUTE_HEADS, SITE_ORIGIN } from '../../src/seo/route-heads.ts';
import { indexableFromVercelConfig, routeOutputFile, SEO_BEGIN, SEO_END } from '../../scripts/seo/head.ts';

const dist = path.resolve('dist');
assert.ok(fs.existsSync(path.join(dist, 'index.html')), 'run this after `npm run build` so dist/ exists');
const indexable = indexableFromVercelConfig(fs.readFileSync('vercel.json', 'utf8'));
const read = (file) => fs.readFileSync(path.join(dist, file), 'utf8');
const attr = (html, pattern) => html.match(pattern)?.[1];
const urlOf = (route) => (route.path === '/' ? `${SITE_ORIGIN}/` : `${SITE_ORIGIN}${route.path}`);
const withoutHead = (html) => html.slice(0, html.indexOf(SEO_BEGIN)) + html.slice(html.indexOf(SEO_END) + SEO_END.length);

const pages = ROUTE_HEADS.map((route) => ({ route, html: read(routeOutputFile(route)) }));

test(`the build covers every route (${ROUTE_HEADS.length}) and each page has one head`, () => {
  assert.ok(pages.length >= 10, `expected at least 10 routes, saw ${pages.length}`);
  for (const { route, html } of pages) {
    assert.equal(html.split(SEO_BEGIN).length - 1, 1, `${route.path} has exactly one seo block`);
    assert.equal([...html.matchAll(/<title>/g)].length, 1, `${route.path} has exactly one <title>`);
    assert.equal([...html.matchAll(/<meta name="description"/g)].length, 1, `${route.path} has exactly one description`);
    assert.doesNotMatch(html, /vof:seo-head/, `${route.path} placeholder was filled`);
  }
});

test('every route has a unique title, description and canonical, with matching Open Graph and Twitter tags', () => {
  const seen = { title: new Set(), description: new Set(), canonical: new Set() };
  for (const { route, html } of pages) {
    const title = attr(html, /<title>([^<]+)<\/title>/);
    const description = attr(html, /<meta name="description" content="([^"]+)"/);
    const canonical = attr(html, /<link rel="canonical" href="([^"]+)"/);
    assert.ok(title && description && canonical, `${route.path} has a title, description and canonical`);
    for (const [key, value] of Object.entries({ title, description, canonical })) {
      assert.ok(!seen[key].has(value), `${route.path} ${key} is unique: ${value}`);
      seen[key].add(value);
    }
    assert.equal(canonical, urlOf(route));
    assert.equal(attr(html, /<meta property="og:url" content="([^"]+)"/), canonical);
    assert.equal(attr(html, /<meta property="og:title" content="([^"]+)"/), title.replace(/"/g, '&quot;'));
    assert.equal(attr(html, /<meta property="og:description" content="([^"]+)"/), description);
    assert.equal(attr(html, /<meta property="og:image" content="([^"]+)"/), `${SITE_ORIGIN}/og-image.jpg`);
    assert.equal(attr(html, /<meta property="og:image:width" content="([^"]+)"/), '1200');
    assert.equal(attr(html, /<meta property="og:image:height" content="([^"]+)"/), '630');
    assert.ok(attr(html, /<meta property="og:image:alt" content="([^"]+)"/));
    assert.equal(attr(html, /<meta property="og:type" content="([^"]+)"/), 'website');
    assert.equal(attr(html, /<meta property="og:site_name" content="([^"]+)"/), 'Vax or Fiction?');
    assert.equal(attr(html, /<meta name="twitter:card" content="([^"]+)"/), 'summary_large_image');
    assert.match(attr(html, /<meta name="theme-color" content="([^"]+)"/) ?? '', /^#[0-9a-f]{6}$/);
    const json = attr(html, /<script type="application\/ld\+json">(.*?)<\/script>/s);
    const graph = JSON.parse(json)['@graph'];
    assert.equal(graph.find((node) => node['@type'] === 'WebPage').url, canonical, `${route.path} JSON-LD names this page`);
  }
});

test(`robots meta, robots.txt and sitemap.xml all follow vercel.json (indexable: ${indexable})`, () => {
  for (const { route, html } of pages) {
    const robots = attr(html, /<meta name="robots" content="([^"]+)"/);
    assert.equal(robots, indexable && route.public ? 'index, follow, max-image-preview:large' : 'noindex, nofollow', route.path);
  }
  const robotsTxt = read('robots.txt');
  const sitemap = read('sitemap.xml');
  const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
  if (indexable) {
    assert.doesNotMatch(robotsTxt, /^Disallow: \/$/m);
    assert.match(robotsTxt, /^Sitemap: https:\/\/vaxorfiction\.com\/sitemap\.xml$/m);
    assert.deepEqual(locs, ROUTE_HEADS.filter((route) => route.public).map(urlOf));
  } else {
    assert.match(robotsTxt, /^Disallow: \/$/m);
    assert.doesNotMatch(robotsTxt, /Sitemap:/);
    assert.deepEqual(locs, []);
  }
  assert.match(sitemap, /^<\?xml version="1.0" encoding="UTF-8"\?>\n<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
});

test('every route copy boots the same app: identical outside the head, build stamp included', () => {
  const home = withoutHead(read('index.html'));
  assert.match(home, /data-build-sha="[0-9a-f]{40}"/);
  assert.match(home, /<script type="module" crossorigin src="\/assets\/index-[^"]+\.js"><\/script>/);
  for (const { route, html } of pages) assert.equal(withoutHead(html), home, `${route.path} differs from index.html outside its head`);
});

test('the static files the head points at are all in the build', () => {
  for (const file of ['og-image.jpg', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'favicon.svg', 'favicon.png', 'llms.txt', 'site.webmanifest']) {
    assert.ok(fs.existsSync(path.join(dist, file)), `dist/${file}`);
  }
  const manifest = JSON.parse(read('site.webmanifest'));
  for (const icon of manifest.icons) assert.ok(fs.existsSync(path.join(dist, icon.src)), `manifest icon ${icon.src}`);
  // The branded 404 keeps its own head, never the app's.
  const notFound = read('404.html');
  assert.match(notFound, /<meta name="robots" content="noindex, nofollow" \/>/);
  assert.doesNotMatch(notFound, /seo:begin/);
});

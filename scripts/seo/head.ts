/**
 * SEO pass (2026-11-12): turns the route head data (src/seo/route-heads.ts) into the tags, files and switch the build
 * writes. Pure functions over strings, so the Vite plugin (scripts/seo/vite-seo-plugin.ts) and the tests share them.
 *
 * THE INDEXABLE SWITCH. vercel.json's site-wide `X-Robots-Tag: noindex, nofollow` header is the one switch. While it is
 * there, the build also writes `noindex, nofollow` into every page, a robots.txt that disallows everything, and an empty
 * sitemap. Delete that header entry from vercel.json and the next build writes indexable pages, an open robots.txt and a
 * full sitemap. Nothing else needs to change, and there is no second flag to forget.
 */
import { ROUTE_HEADS, SITE_AUTHOR, SITE_NAME, SITE_ORIGIN, SITE_TAGLINE, type RouteHead } from '../../src/seo/route-heads.ts';

/** The link-preview card, drawn by scripts/seo/render-og-image.mjs. Kept out of src, where only looks may name a picture. */
export const OG_IMAGE = {
  path: '/og-image.jpg',
  type: 'image/jpeg',
  width: 1200,
  height: 630,
  alt: 'The Vax or Fiction? wordmark under stage lights asking "What\'s your best prediction?" beside a fact or fiction card that reads "An inactivated flu shot can give someone influenza."',
} as const;

export const SEO_BEGIN = '<!-- seo:begin -->';
export const SEO_END = '<!-- seo:end -->';
/** Where index.html asks for its head. */
export const SEO_PLACEHOLDER = '<!-- vof:seo-head -->';

interface HeaderRule { source?: string; headers?: Array<{ key?: string; value?: string }> }

/** True unless vercel.json still sends a noindex X-Robots-Tag on every path. */
export function indexableFromVercelConfig(vercelJsonText: string): boolean {
  const config = JSON.parse(vercelJsonText) as { headers?: HeaderRule[] };
  const noindex = (config.headers ?? []).some((rule) =>
    rule.source === '/(.*)' &&
    (rule.headers ?? []).some((header) => header.key?.toLowerCase() === 'x-robots-tag' && /noindex/i.test(header.value ?? '')));
  return !noindex;
}

/** The colour the browser chrome wears: the stage navy from the design tokens, never a copy of it. */
export function themeColorFromTokens(tokensCss: string): string {
  const match = tokensCss.match(/--color-stage-deep:\s*(#[0-9a-fA-F]{6});/);
  if (!match?.[1]) throw new Error('src/design/tokens.css has no --color-stage-deep hex');
  return match[1].toLowerCase();
}

export function absoluteUrl(path: string): string {
  return path === '/' ? `${SITE_ORIGIN}/` : `${SITE_ORIGIN}${path}`;
}

function escapeAttr(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeText(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function robotsContent(route: RouteHead, indexable: boolean): string {
  return indexable && route.public ? 'index, follow, max-image-preview:large' : 'noindex, nofollow';
}

/** Schema.org graph: the site, the game, its maker, and the page itself. */
export function structuredData(route: RouteHead): Record<string, unknown> {
  const siteId = `${SITE_ORIGIN}/#website`;
  const gameId = `${SITE_ORIGIN}/#game`;
  const personId = `${SITE_ORIGIN}/#author`;
  const home = ROUTE_HEADS.find((item) => item.path === '/');
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': siteId,
        url: absoluteUrl('/'),
        name: SITE_NAME,
        description: home?.description,
        inLanguage: 'en-US',
        publisher: { '@id': personId },
      },
      {
        '@type': ['VideoGame', 'WebApplication'],
        '@id': gameId,
        name: SITE_NAME,
        url: absoluteUrl('/'),
        description: home?.description,
        slogan: SITE_TAGLINE,
        genre: ['Trivia', 'Party game', 'Educational game'],
        about: 'Vaccine myths and facts',
        applicationCategory: 'GameApplication',
        operatingSystem: 'Any web browser',
        gamePlatform: 'Web browser',
        playMode: ['SinglePlayer', 'MultiPlayer'],
        inLanguage: 'en-US',
        isAccessibleForFree: true,
        image: absoluteUrl(OG_IMAGE.path),
        author: { '@id': personId },
        creator: { '@id': personId },
      },
      {
        '@type': 'Person',
        '@id': personId,
        name: SITE_AUTHOR,
        jobTitle: 'Pharmacist',
        url: 'https://kvmadden.com',
      },
      {
        '@type': 'WebPage',
        '@id': `${absoluteUrl(route.path)}#webpage`,
        url: absoluteUrl(route.path),
        name: route.title,
        description: route.description,
        inLanguage: 'en-US',
        isPartOf: { '@id': siteId },
        ...(route.path === '/' || route.path === '/play' ? { mainEntity: { '@id': gameId } } : {}),
        primaryImageOfPage: { '@type': 'ImageObject', url: absoluteUrl(OG_IMAGE.path), width: OG_IMAGE.width, height: OG_IMAGE.height },
      },
    ],
  };
}

/** Everything one route says about itself, wrapped in begin and end markers so the build can swap it per route. */
export function renderHead(route: RouteHead, { indexable, themeColor }: { indexable: boolean; themeColor: string }): string {
  const url = absoluteUrl(route.path);
  const image = absoluteUrl(OG_IMAGE.path);
  // `</` can never appear inside the JSON-LD block, so the data cannot close its own script element.
  const json = JSON.stringify(structuredData(route)).replace(/</g, '\\u003c');
  const tags = [
    `<title>${escapeText(route.title)}</title>`,
    `<meta name="description" content="${escapeAttr(route.description)}" />`,
    `<meta name="robots" content="${robotsContent(route, indexable)}" />`,
    `<link rel="canonical" href="${url}" />`,
    `<meta name="theme-color" content="${themeColor}" />`,
    `<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />`,
    `<link rel="manifest" href="/site.webmanifest" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${escapeAttr(SITE_NAME)}" />`,
    `<meta property="og:locale" content="en_US" />`,
    `<meta property="og:title" content="${escapeAttr(route.title)}" />`,
    `<meta property="og:description" content="${escapeAttr(route.description)}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:image" content="${image}" />`,
    `<meta property="og:image:type" content="${OG_IMAGE.type}" />`,
    `<meta property="og:image:width" content="${OG_IMAGE.width}" />`,
    `<meta property="og:image:height" content="${OG_IMAGE.height}" />`,
    `<meta property="og:image:alt" content="${escapeAttr(OG_IMAGE.alt)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escapeAttr(route.title)}" />`,
    `<meta name="twitter:description" content="${escapeAttr(route.description)}" />`,
    `<meta name="twitter:image" content="${image}" />`,
    `<meta name="twitter:image:alt" content="${escapeAttr(OG_IMAGE.alt)}" />`,
    `<script type="application/ld+json">${json}</script>`,
  ];
  return [SEO_BEGIN, ...tags, SEO_END].join('\n    ');
}

/** Swaps the marked head block in a built page for another route's. */
export function replaceHead(html: string, head: string): string {
  const begin = html.indexOf(SEO_BEGIN);
  const end = html.indexOf(SEO_END);
  if (begin < 0 || end < begin) throw new Error('the page has no seo:begin/seo:end block to replace');
  return html.slice(0, begin) + head + html.slice(end + SEO_END.length);
}

export function robotsTxt(indexable: boolean): string {
  if (!indexable) {
    return [
      '# Vax or Fiction? is not open to search engines or AI crawlers yet.',
      '# The build writes an open robots.txt and a full sitemap once vercel.json drops its noindex X-Robots-Tag header.',
      'User-agent: *',
      'Disallow: /',
      '',
    ].join('\n');
  }
  return [
    '# Vax or Fiction? A vaccine myth or fact game. A plain-text guide for language models: /llms.txt',
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    'Disallow: /remote',
    '',
    `Sitemap: ${SITE_ORIGIN}/sitemap.xml`,
    '',
  ].join('\n');
}

export function sitemapXml(indexable: boolean): string {
  const urls = indexable
    ? ROUTE_HEADS.filter((route) => route.public).map((route) =>
      `  <url>\n    <loc>${absoluteUrl(route.path)}</loc>\n    <changefreq>monthly</changefreq>\n    <priority>${route.path === '/' ? '1.0' : route.path === '/play' ? '0.9' : '0.5'}</priority>\n  </url>`)
    : [];
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    '</urlset>',
    '',
  ].join('\n');
}

export function webManifest(themeColor: string): string {
  const home = ROUTE_HEADS.find((route) => route.path === '/');
  return `${JSON.stringify({
    name: SITE_NAME,
    short_name: 'Vax or Fiction',
    description: home?.description,
    start_url: '/',
    scope: '/',
    // "browser" keeps a home-screen launch in a normal tab, exactly how the game opens today.
    display: 'browser',
    background_color: themeColor,
    theme_color: themeColor,
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }, null, 2)}\n`;
}

/**
 * The output file a route's page is written to, relative to dist. Home stays index.html. A flat about.html rather than
 * about/index.html: a directory would make /about/ answer 200 (tests/integration/static-404-routing.test.mjs holds it to
 * a real 404), and vercel.json's rewrite still serves the file at the bare /about.
 */
export function routeOutputFile(route: RouteHead): string {
  return route.path === '/' ? 'index.html' : `${route.path.slice(1)}.html`;
}

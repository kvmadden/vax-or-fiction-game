/**
 * SEO pass (2026-11-12). index.html carries a placeholder the home head fills, in development and in the build alike.
 * After the build writes dist/index.html, this copies it once per other route in src/seo/route-heads.ts with that
 * route's head swapped in (dist/about.html and so on, which vercel.json's rewrites serve), and writes robots.txt,
 * sitemap.xml and site.webmanifest. The page body, scripts and build stamp stay byte-identical across the copies, so
 * every address still boots the same app.
 */
import { readFileSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Plugin } from 'vite';
import { ROUTE_HEADS } from '../../src/seo/route-heads.ts';
import {
  SEO_PLACEHOLDER,
  indexableFromVercelConfig,
  renderHead,
  replaceHead,
  robotsTxt,
  routeOutputFile,
  sitemapXml,
  themeColorFromTokens,
  webManifest,
} from './head.ts';

export function seoHeads(root: string): Plugin {
  const indexable = indexableFromVercelConfig(readFileSync(path.join(root, 'vercel.json'), 'utf8'));
  const themeColor = themeColorFromTokens(readFileSync(path.join(root, 'src/design/tokens.css'), 'utf8'));
  const home = ROUTE_HEADS.find((route) => route.path === '/');
  if (!home) throw new Error('src/seo/route-heads.ts has no head for /');
  let outDir = path.join(root, 'dist');
  let isBuild = false;
  return {
    name: 'vof-seo-heads',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
      isBuild = config.command === 'build';
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html, ctx) {
        // Only the app's own page. 404.html keeps its own head, and dev-only pages (the og card) have none.
        if (path.resolve(ctx.filename) !== path.join(root, 'index.html')) return html;
        if (!html.includes(SEO_PLACEHOLDER)) throw new Error('index.html lost its <!-- vof:seo-head --> placeholder');
        return html.replace(SEO_PLACEHOLDER, renderHead(home, { indexable, themeColor }));
      },
    },
    async closeBundle() {
      // closeBundle also runs when the dev server closes. Only a finished build has a fresh dist/index.html.
      if (!isBuild) return;
      let built: string;
      try { built = await readFile(path.join(outDir, 'index.html'), 'utf8'); } catch { return; }
      for (const route of ROUTE_HEADS) {
        if (route.path === '/') continue;
        const file = path.join(outDir, routeOutputFile(route));
        await mkdir(path.dirname(file), { recursive: true });
        await writeFile(file, replaceHead(built, renderHead(route, { indexable, themeColor })));
      }
      await writeFile(path.join(outDir, 'robots.txt'), robotsTxt(indexable));
      await writeFile(path.join(outDir, 'sitemap.xml'), sitemapXml(indexable));
      await writeFile(path.join(outDir, 'site.webmanifest'), webManifest(themeColor));
    },
  };
}

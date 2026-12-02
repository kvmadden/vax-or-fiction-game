// Perf pass (2026-11-12): the landing page warms /play into the cache, hashed assets are immutable, and a pattern tile is one
// request, not two. These pin each of those so a later change that undoes one fails here rather than only feeling slow.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { warmSoloRoute } from '../../src/solo/warm-solo.ts';

type Fetched = string[];

function fakePage(list: unknown, connection?: { saveData?: boolean; effectiveType?: string }) {
  const fetched: Fetched = [];
  const g = globalThis as Record<string, unknown>;
  g.window = { requestIdleCallback: (cb: () => void) => { cb(); return 1; }, setTimeout, addEventListener() {}, removeEventListener() {} };
  Object.defineProperty(globalThis, 'navigator', { value: { connection }, configurable: true });
  g.fetch = async (url: string) => { fetched.push(url); return { arrayBuffer: async () => new ArrayBuffer(0) }; };
  const doc = {
    readyState: 'complete',
    getElementById: (id: string) => (id === 'vof-solo-warm' && list !== undefined ? { textContent: typeof list === 'string' ? list : JSON.stringify(list) } : null),
  } as unknown as Document;
  return { doc, fetched };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 10));

describe('perf pass: warm the solo route from the landing page', () => {
  it('fetches every same-origin file the build names, and nothing else', async () => {
    const { doc, fetched } = fakePage(['/assets/SoloSuite-abc.js', '/assets/SoloSuite-abc.css', 'https://elsewhere.example/x.js', 7]);
    warmSoloRoute(doc);
    await settle();
    assert.deepEqual(fetched.sort(), ['/assets/SoloSuite-abc.css', '/assets/SoloSuite-abc.js']);
  });

  it('does nothing without a list (development), with a broken list, or on a data saver', async () => {
    for (const [list, connection] of [[undefined, undefined], ['not json', undefined], [['/assets/a.js'], { saveData: true }], [['/assets/a.js'], { effectiveType: 'slow-2g' }]] as const) {
      const { doc, fetched } = fakePage(list, connection as { saveData?: boolean; effectiveType?: string } | undefined);
      warmSoloRoute(doc);
      await settle();
      assert.deepEqual(fetched, [], `no fetch for ${JSON.stringify([list, connection])}`);
    }
  });
});

describe('perf pass: caching and requests', () => {
  it('serves hashed /assets files as immutable, and keeps the page itself revalidating', () => {
    const cfg = JSON.parse(fs.readFileSync(path.resolve('vercel.json'), 'utf8')) as { headers: { source: string; headers: { key: string; value: string }[] }[] };
    const cacheFor = (url: string) => cfg.headers.filter((rule) => new RegExp(`^${rule.source}$`).test(url)).flatMap((rule) => rule.headers).filter((h) => h.key === 'Cache-Control').at(-1)?.value;
    assert.match(cacheFor('/assets/index-CeB3T_rp.js') ?? '', /immutable/);
    assert.match(cacheFor('/assets/index-DPfv__jO.css') ?? '', /immutable/);
    assert.equal(cacheFor('/assets/fonts/ibm-plex-sans-latin-500-normal.woff2')?.includes('immutable'), false, 'fonts are not hashed, so never immutable');
    assert.equal(cacheFor('/assets/audio/vax-or-fiction/walkin.mp3'), undefined, 'audio keeps the platform default');
    assert.equal(cacheFor('/'), 'no-cache');
  });

  it('asks for a pattern tile in CORS mode, the way its CSS mask does, so the file downloads once', () => {
    const source = fs.readFileSync(path.resolve('src/looks/patterns/TopicPattern.tsx'), 'utf8');
    assert.match(source, /image\.crossOrigin = "anonymous"/);
  });

  it('preloads the 400 weight with the page and the reveal\'s 500 weight at low priority', () => {
    const html = fs.readFileSync(path.resolve('index.html'), 'utf8');
    assert.match(html, /rel="preload" href="\/assets\/fonts\/ibm-plex-sans-latin-400-normal\.woff2"/);
    assert.match(html, /rel="preload" href="\/assets\/fonts\/ibm-plex-sans-latin-500-normal\.woff2"[^>]*fetchpriority="low"/);
  });
});

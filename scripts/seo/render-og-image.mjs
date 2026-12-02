// Draws public/og-image.jpg, the 1200 by 630 link-preview card, from scripts/seo/og-card.html on the app's own Vite dev
// server, so it wears the real fonts, tokens, wordmark and stage. Motion is reduced, so the stage cones hold still and
// every run draws the same picture. Run it again after the wordmark, the tagline or the stage changes:
//   node scripts/seo/render-og-image.mjs
// It also writes public/apple-touch-icon.png (180), public/icon-192.png and public/icon-512.png from public/favicon.svg,
// drawn edge to edge on the navy (iOS and Android round the corners themselves, and a transparent corner turns black).
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const OUT = path.resolve('public/og-image.jpg');
// A high-quality JPEG keeps the stage gradients and grain smooth and the file well under the roughly 300 KB some chat
// apps (WhatsApp) allow for a link preview. The script refuses to write a bigger one.
const QUALITY = 88;
const MAX_BYTES = 300_000;
const ICONS = [
  { file: 'public/apple-touch-icon.png', size: 180 },
  { file: 'public/icon-192.png', size: 192 },
  { file: 'public/icon-512.png', size: 512 },
];

// Vite runs in this process (no startup bound to trip on a busy machine) and both it and the browser always close.
const server = await createServer({ server: { port: 0, host: '127.0.0.1', hmr: false }, logLevel: 'error' });
await server.listen();
const url = server.resolvedUrls?.local?.[0]?.replace(/\/$/, '');
const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  await page.goto(`${url}/scripts/seo/og-card.html`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-og-card] .show-wordmark__syringe');
  await page.evaluate(async () => { await document.fonts.ready; });
  const fonts = await page.evaluate(() => [...document.fonts].filter((font) => font.status === 'loaded').map((font) => `${font.family} ${font.weight}`));
  if (!fonts.some((font) => font.includes('IBM Plex Sans'))) throw new Error(`IBM Plex Sans never loaded (${fonts.join(', ')})`);
  // Nothing on the card may spill past the frame.
  const spill = await page.evaluate(() => [...document.querySelectorAll('[data-og-card] *')]
    .map((node) => ({ node: node.className, box: node.getBoundingClientRect() }))
    .filter(({ node, box }) => !String(node).includes('stage-cone') && !String(node).includes('show-lights') && box.width > 0 && (box.left < 0 || box.top < 0 || box.right > 1200 || box.bottom > 630))
    .map(({ node }) => String(node)));
  if (spill.length) throw new Error(`the og card spills past 1200 by 630: ${spill.join(', ')}`);
  await page.waitForTimeout(400);
  const jpeg = await page.screenshot({ type: 'jpeg', quality: QUALITY, clip: { x: 0, y: 0, width: 1200, height: 630 } });
  if (jpeg.length > MAX_BYTES) throw new Error(`the og image is ${jpeg.length} bytes, over the ${MAX_BYTES} link-preview budget`);
  await writeFile(OUT, jpeg);
  console.log(`wrote ${path.relative(process.cwd(), OUT)} (${jpeg.length} bytes) with ${[...new Set(fonts)].join(', ')}`);

  const svg = (await readFile(path.resolve('public/favicon.svg'), 'utf8')).replace(/rx="\d+"/, 'rx="0"');
  const data = Buffer.from(svg).toString('base64');
  for (const icon of ICONS) {
    const iconPage = await context.newPage();
    await iconPage.setViewportSize({ width: icon.size, height: icon.size });
    await iconPage.setContent(`<html><body style="margin:0"><img src="data:image/svg+xml;base64,${data}" width="${icon.size}" height="${icon.size}" style="display:block"></body></html>`);
    await iconPage.waitForFunction(() => { const img = document.querySelector('img'); return img.complete && img.naturalWidth > 0; });
    await writeFile(path.resolve(icon.file), await iconPage.screenshot({ clip: { x: 0, y: 0, width: icon.size, height: icon.size } }));
    console.log(`wrote ${icon.file}`);
    await iconPage.close();
  }
  await context.close();
} finally {
  await browser.close();
  await server.close();
}

import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import type { Server as HttpServer } from 'node:http'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { seoHeads } from './scripts/seo/vite-seo-plugin.ts'

// The build stamps its commit on <html data-build-sha>. Outside a git checkout (a tarball, a copy) it falls back
// to VOF_BUILD_SHA or "local" instead of failing the build.
function resolveBuildSha(): string {
  if (process.env.VOF_BUILD_SHA) return process.env.VOF_BUILD_SHA
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  } catch {
    return 'local'
  }
}
const buildSha = resolveBuildSha()

function roomRelay(): Plugin {
  return {
    name: 'vof-room-relay',
    apply: 'serve',
    async configureServer(server) {
      if (!server.httpServer) return
      const { attachRoomRelay } = await import('./server/room-relay.mjs')
      const relay = attachRoomRelay(server.httpServer as HttpServer)
      server.httpServer.once('close', () => { void relay.close() })
    },
  }
}

function artifactIdentity(): Plugin {
  return {
    name: 'vof-artifact-identity',
    transformIndexHtml(html) {
      return html.replace('<html', `<html data-build-sha="${buildSha}"`)
    },
  }
}

/**
 * Perf pass (2026-11-12): the landing page warms the solo route. "Play on your own" is a full page load of /play, which
 * then waits on SoloSuite, its shared chunks and every topic deck (the picker's round counts) before it settles. This
 * names those built files in index.html, and src/solo/warm-solo.ts fetches them at low priority once the landing page
 * is idle, so /play reads them from the browser cache (vercel.json makes hashed assets immutable). Build only: in
 * development there is no bundle and nothing is named.
 */
function soloRouteWarmList(): Plugin {
  return {
    name: 'vof-solo-route-warm',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        if (!ctx.bundle || !ctx.filename.endsWith('index.html') || ctx.filename.endsWith('404.html')) return html;
        const chunks = Object.values(ctx.bundle).filter((item) => item.type === 'chunk')
        const solo = chunks.find((chunk) => chunk.facadeModuleId?.endsWith('/src/solo/SoloSuite.tsx'));
        if (!solo) return html;
        const entry = chunks.find((chunk) => chunk.isEntry && chunk.facadeModuleId?.endsWith('/index.html'));
        const already = new Set<string>();
        const markLoaded = (name: string) => {
          if (already.has(name)) return;
          already.add(name);
          const chunk = ctx.bundle?.[name];
          if (chunk?.type === 'chunk') for (const dep of chunk.imports) markLoaded(dep);
        };
        if (entry) markLoaded(entry.fileName);
        const files = new Set<string>();
        const visit = (name: string) => {
          // A drawn look's stylesheets load only for a page that wears one, never on the default look solo opens in.
          if (files.has(name) || already.has(name) || name.includes('looks-styles')) return;
          files.add(name);
          const chunk = ctx.bundle?.[name];
          if (chunk?.type !== 'chunk') return;
          for (const css of chunk.viteMetadata?.importedCss ?? []) files.add(css);
          for (const dep of [...chunk.imports, ...chunk.dynamicImports]) visit(dep);
        };
        visit(solo.fileName);
        const urls = [...files].map((file) => `/${file}`);
        const json = JSON.stringify(urls).replace(/</g, '\\u003c');
        return html.replace('</head>', `    <script type="application/json" id="vof-solo-warm">${json}</script>\n  </head>`);
      },
    },
  };
}

/**
 * Backgrounds pass (2026-11-13): a page that wears a drawn look (Studio, Case file or 70s) waits for that look's stylesheet before it
 * shows anything, and the stylesheet used to be requested only once the app's script had run, so it came last, one round trip
 * behind everything else. This puts a stylesheet preload in the page head for exactly those visitors, read from the same two places
 * the app reads its look from (the ?look= flag, then the remembered pick in localStorage, src/looks/look.ts). Today pages ask for
 * nothing. The preload is not the stylesheet: the app still adds the real link, and the browser reuses the download. Build only.
 */
function lookStylesPreload(): Plugin {
  return {
    name: 'vof-look-styles-preload',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        if (!ctx.bundle || !ctx.filename.endsWith('index.html') || ctx.filename.endsWith('404.html')) return html;
        const sheet = Object.values(ctx.bundle).find((item) => item.type === 'asset' && /^assets\/looks-styles-[^/]+\.css$/.test(item.fileName));
        if (!sheet) return html;
        const href = JSON.stringify(`/${sheet.fileName}`).replace(/</g, '\\u003c');
        const script = `<script>(function(){try{var m=/[?&]look=(studio|casefile|seventies)(?:&|$)/.exec(location.search);var l=m?m[1]:localStorage.getItem('vof:show-look');if(l==='studio'||l==='casefile'||l==='seventies'){var k=document.createElement('link');k.rel='preload';k.as='style';k.href=${href};document.head.appendChild(k);}}catch(e){}})();</script>`;
        // Solo's own page: /play is a full page load, so its route chunk, the topic decks and its stylesheets are named in the page's
        // warm list (soloRouteWarmList). Here they are asked for in parallel with the entry script instead of one round trip behind
        // it, so the topic list is not a blank page while the lazy chunks arrive one after another.
        const play = `<script>(function(){if(location.pathname.replace(/\\/$/,'')!=='/play')return;try{var e=document.getElementById('vof-solo-warm');if(!e)return;JSON.parse(e.textContent).forEach(function(u){if(typeof u!=='string'||u.charAt(0)!=='/')return;var l=document.createElement('link');if(/\\.css$/.test(u)){l.rel='preload';l.as='style';}else{l.rel='modulepreload';}l.href=u;document.head.appendChild(l);});}catch(x){}})();</script>`;
        return html.replace('<!-- vof:look-preload -->', script).replace('</head>', `    ${play}\n  </head>`);
      },
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    roomRelay(),
    artifactIdentity(),
    soloRouteWarmList(),
    lookStylesPreload(),
    seoHeads(fileURLToPath(new URL('.', import.meta.url))),
  ],
  build: {
    target: 'es2022',
    // TW-7: tests/integration/remote-cue-isolation.test.mjs builds the phone's real chunk set from
    // this (dist/.vite/manifest.json) instead of sniffing each built file's text for markers that
    // could miss a shared chunk the phone also loads (the entry chunk, or one it imports statically
    // that happens not to carry any of those literal marker strings itself).
    // MANIFEST (round 7): that manifest names every source module path (16 of them, Admin.tsx
    // included), so shipping it unconditionally put a map of the app's internal structure in the
    // production artifact for no runtime reason. `npm run check`'s build step sets
    // VOF_BUILD_MANIFEST=1 for exactly this one build (package.json scripts.check), so
    // remote-cue-isolation still gets its manifest there. A plain `npm run build` does not.
    manifest: process.env.VOF_BUILD_MANIFEST === '1',
    rollupOptions: {
      // 404.html (VOF-45 fix pass) is a second real HTML entry, not a copied public/ file, so it
      // gets the same processing index.html does: its <link rel="stylesheet"> is resolved,
      // hashed and bundled through the real CSS pipeline, and artifactIdentity's
      // transformIndexHtml hook (below) stamps data-build-sha on it too. Vite mirrors an HTML
      // input's own relative path in the output, so this still lands at dist/404.html, exactly
      // where Vercel's static routing looks for it.
      input: {
        index: fileURLToPath(new URL('./index.html', import.meta.url)),
        notFound: fileURLToPath(new URL('./404.html', import.meta.url)),
      },
      output: {
        entryFileNames: 'assets/[name]-[hash].js',
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash].[ext]',
      },
    },
  },
  server: {
    host: true,
    // Phones on a LAN reach the dev server by IP. Add a tunnel host here if you use one.
    allowedHosts: ['localhost'],
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
})

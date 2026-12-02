/**
 * Perf pass (2026-11-12): warms the solo route from the landing page. "Play on your own" is a full page load of /play,
 * so its chunks, the topic decks behind the picker's round counts are fetched here first, at
 * low priority, once this page has loaded and gone idle. They land in the browser cache only: nothing here runs a module
 * or adds a stylesheet to this page, so the landing page looks and behaves exactly as before. The build names the files
 * (vite.config.ts, soloRouteWarmList); in development the list is absent and this does nothing.
 */
export function warmSoloRoute(doc: Document = document): () => void {
  const list = doc.getElementById('vof-solo-warm');
  if (!list?.textContent) return () => {};
  let urls: string[];
  try {
    const parsed: unknown = JSON.parse(list.textContent);
    urls = Array.isArray(parsed) ? parsed.filter((url): url is string => typeof url === 'string' && url.startsWith('/')) : [];
  } catch {
    return () => {};
  }
  // A data saver, or a connection the browser calls 2G, is left alone: the warm is a nicety, never a cost.
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (connection?.saveData || /(^|-)2g$/.test(connection?.effectiveType ?? '')) return () => {};
  let cancelled = false;
  const controller = typeof AbortController === 'undefined' ? null : new AbortController();
  const run = async () => {
    // Two at a time, so a tap on the page is never queued behind a burst of requests.
    const queue = [...urls];
    const worker = async () => {
      while (!cancelled && queue.length) {
        const url = queue.shift()!;
        try {
          const response = await fetch(url, { credentials: 'same-origin', signal: controller?.signal, priority: 'low' } as RequestInit);
          await response.arrayBuffer();
        } catch {
          // A miss here only means /play fetches that file itself, as it always did.
        }
      }
    };
    await Promise.all([worker(), worker()]);
  };
  const idle = (callback: () => void) => {
    const w = window as Window & { requestIdleCallback?: (cb: () => void, options?: { timeout: number }) => number };
    if (w.requestIdleCallback) w.requestIdleCallback(callback, { timeout: 2000 });
    else window.setTimeout(callback, 300);
  };
  const start = () => idle(() => { if (!cancelled) void run(); });
  if (doc.readyState === 'complete') start();
  else window.addEventListener('load', start, { once: true });
  return () => {
    cancelled = true;
    window.removeEventListener('load', start);
    // Leaving for /play keeps what has landed. Only an unmount that is not a navigation stops the rest.
  };
}

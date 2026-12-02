import { useSyncExternalStore } from 'react';
import { handJourneyMusic, type JourneyPage } from './journey-music';
import { ROUTE_HEADS } from '../seo/route-heads';

/**
 * One page for the landing, solo and the site pages (2026-11-12). They used to be full page loads, and a page load
 * ends every sound and needs a fresh tap before music may play again, so the music could never carry. Moving between
 * them now swaps the screen in place with history.pushState, and the back button works through popstate. Hosting,
 * joining and the remote stay full page loads.
 */
const JOURNEY_EVENT = 'vof-journey';
let pagesOf: (path: string) => JourneyPage | null = () => null;

export function configureJourney(classify: (path: string) => JourneyPage | null) {
  pagesOf = classify;
}

export function journeyPage(path: string): JourneyPage | null {
  return pagesOf(path);
}

let lastPath = typeof window !== 'undefined' ? window.location.pathname : '/';

/**
 * A move in place keeps the head the build wrote for the first page (scripts/seo, src/seo/route-heads.ts), so the tab's
 * title and the description follow the page from the same list.
 */
function applyHead(path: string) {
  const head = ROUTE_HEADS.find((entry) => entry.path === path);
  if (!head) return;
  document.title = head.title;
  document.querySelector('meta[name="description"]')?.setAttribute('content', head.description);
}

function announce() {
  const path = window.location.pathname;
  applyHead(path);
  const from = pagesOf(lastPath);
  const to = pagesOf(path);
  lastPath = path;
  if (from && to) handJourneyMusic(from, to);
  window.dispatchEvent(new Event(JOURNEY_EVENT));
}

/** Moves to another page of the journey in place. Returns false (and does nothing) when the path is not one. */
export function navigateInJourney(path: string): boolean {
  if (!pagesOf(path) || !pagesOf(window.location.pathname)) return false;
  if (path === window.location.pathname) return true;
  window.history.pushState({ journey: true }, '', path);
  window.scrollTo(0, 0);
  announce();
  return true;
}

let installed = false;

/** Catches same-page links and the back button, once. */
export function installJourneyNavigation() {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  window.addEventListener('popstate', announce);
  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
    if (!(link instanceof HTMLAnchorElement) || (link.target && link.target !== '_self') || link.hasAttribute('download')) return;
    const url = new URL(link.href, window.location.href);
    if (url.origin !== window.location.origin || url.search || url.hash) return;
    if (navigateInJourney(url.pathname)) event.preventDefault();
  });
}

function subscribe(listener: () => void) {
  window.addEventListener(JOURNEY_EVENT, listener);
  return () => window.removeEventListener(JOURNEY_EVENT, listener);
}

export function useJourneyPath(): string {
  return useSyncExternalStore(subscribe, () => window.location.pathname, () => '/');
}

import { flushSync } from 'react-dom';

/**
 * Screen-to-screen motion for solo play (motion pass, 2026-11-12). Where the browser has View Transitions (Safari 18,
 * Chrome 111 and later), a solo step is one designed move: the header and the footer button hold still, the content
 * slides and crossfades, and the backdrop art drifts a few pixels less than the content, so it reads as a layer behind
 * it. The motion itself lives in src/styles/view-transitions.css. Without the API, or with reduced motion, the update
 * just runs and PhoneLayout's own crossfade plays instead.
 *
 * `direction` sets data-vt on the root for the length of the transition, so the stylesheet can slide forward or back,
 * and PhoneLayout can tell its own entrance not to play on top of this one.
 */

export type ViewTransitionDirection = 'forward' | 'back';

interface ViewTransitionLike { finished: Promise<void> }
type ViewTransitionDocument = Document & { startViewTransition?: (update: () => void) => ViewTransitionLike };

export function canViewTransition(): boolean {
  if (typeof document === 'undefined' || typeof window === 'undefined') return false;
  if (typeof (document as ViewTransitionDocument).startViewTransition !== 'function') return false;
  return !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/** True while a view transition's update is rendering, so a screen's own entrance can stand down for it. */
export function inViewTransition(): boolean {
  return typeof document !== 'undefined' && Boolean(document.documentElement.dataset.vt);
}

/**
 * A plain crossfade of the whole page, for a change that restyles everything at once (a look picked on the landing screen).
 * It sets no data-vt, so none of the solo step's slides or drifts join in: the browser's own root crossfade plays at the
 * shared duration. Without the API, or with reduced motion, the update just runs.
 */
export function crossfade(update: () => void): void {
  if (!canViewTransition()) {
    update();
    return;
  }
  try {
    (document as ViewTransitionDocument).startViewTransition!(() => {
      flushSync(update);
    });
  } catch {
    update();
  }
}

export function withViewTransition(update: () => void, direction: ViewTransitionDirection = 'forward'): void {
  if (!canViewTransition()) {
    update();
    return;
  }
  const root = document.documentElement;
  root.dataset.vt = direction;
  try {
    const transition = (document as ViewTransitionDocument).startViewTransition!(() => {
      flushSync(update);
    });
    void transition.finished.catch(() => undefined).finally(() => {
      if (root.dataset.vt === direction) delete root.dataset.vt;
    });
  } catch {
    delete root.dataset.vt;
    update();
  }
}

import React, { useLayoutEffect, useRef } from 'react';
import { fitScreen, REVEAL_FIT_STEPS } from './solo-fit';

/**
 * One screen, never a scroll (Kevin, 2026-11-12: "the stuff in solo mode needs to always fit on one screen without
 * need to scroll when playing"). Wraps one solo play screen inside PhoneLayout's content box and, before the browser
 * paints, steps the screen down until it fits that box: first the reveal and the close fold their longer detail behind
 * a More sheet (SoloMore), then the whole screen zooms down in small steps. A step is only taken when the one before
 * it still overflows, so a screen that already fits is left exactly as designed. Controls keep 44px at every step
 * (solo.css divides their floor by the zoom).
 */
export const SoloFit: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    // The screen's own root is fitted in place, not wrapped, so every rule written for PhoneLayout's direct children
    // (the phone column, the desktop stage) still reaches it. The hidden probe only finds it.
    const content = ref.current?.closest<HTMLElement>('[data-role="phone-content"]');
    const node = content?.firstElementChild as HTMLElement | null | undefined;
    if (!node || !content || node === ref.current) return undefined;
    node.classList.add('solo-fit');
    let alive = true;
    // A reveal must not trade away readable type to fit: its last resort moves the
    // repeated question into More rather than zooming the takeaway and source.
    const revealSteps = node.matches('[data-role="phone-reveal"][data-screen="combined"]')
      ? REVEAL_FIT_STEPS : undefined;
    const fit = () => { if (alive) fitScreen(node, content, revealSteps); };
    fit();
    // Content that changes inside the screen (an order's next page, a pick, a late line) refits before it paints.
    // Attributes are left out: animation writes styles every frame, and a refit per frame would cost layout for nothing.
    const mutations = new MutationObserver(fit);
    mutations.observe(node, { childList: true, subtree: true, characterData: true });
    // The box itself only changes with the viewport (rotation, the browser bar), never with the fit.
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit);
    resize?.observe(content);
    window.addEventListener('resize', fit);
    void document.fonts?.ready.then(fit);
    return () => {
      alive = false;
      mutations.disconnect();
      resize?.disconnect();
      window.removeEventListener('resize', fit);
    };
  }, []);
  return <>{children}<span ref={ref} hidden data-role="solo-fit-probe" /></>;
};

export default SoloFit;

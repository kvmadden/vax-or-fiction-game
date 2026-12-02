/**
 * Effects rest while nobody can see them (2026-11-12). When the page is hidden (another tab, a locked phone, the app in the
 * background) the root carries data-page-hidden and src/styles/effects.css pauses every CSS animation, so the looping cones,
 * bulbs and sheens stop drawing and resume where they were when the page comes back.
 */
export function pauseEffectsWhenHidden(doc: Document = document): () => void {
  const sync = () => {
    if (doc.visibilityState === 'hidden') doc.documentElement.dataset.pageHidden = '';
    else delete doc.documentElement.dataset.pageHidden;
  };
  sync();
  doc.addEventListener('visibilitychange', sync);
  return () => doc.removeEventListener('visibilitychange', sync);
}

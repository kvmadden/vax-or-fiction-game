/** SoloFit's steps and its fitting loop (src/solo/SoloFit.tsx), kept apart so the component file exports only it. */
export interface FitStep { more: boolean; zoom: number; compact?: boolean; essential?: boolean; tight?: boolean; priority?: boolean }

export const FIT_STEPS: readonly FitStep[] = [
  { more: false, zoom: 1 },
  { more: true, zoom: 1 },
  { more: true, zoom: 0.94 },
  { more: true, zoom: 0.88 },
  { more: true, zoom: 0.82 },
  { more: true, zoom: 0.76 },
  // Last resorts, for the longest order reveal on the shortest phones. No screen in today's bank needs past 0.72.
  { more: true, zoom: 0.72 },
  { more: true, zoom: 0.68 },
];

/** A revealed answer stays readable: fold optional detail, tighten card spacing, then put
 * the full question in More on exceptionally short screens. Never zoom the answer text. */
export const REVEAL_FIT_STEPS: readonly FitStep[] = [
  { more: false, zoom: 1 },
  { more: true, zoom: 1 },
  { more: true, zoom: 1, compact: true },
  { more: true, zoom: 1, compact: true, essential: true },
  // The shortest phones (375x548): the kicker above the card waits for a screen reader and gives its row back.
  { more: true, zoom: 1, compact: true, essential: true, tight: true },
  // If even that cannot fit, put the takeaway and first source ahead of the long answer visually.
  // The complete verdict and details remain in the screen. Nothing is clipped or shrunk.
  { more: true, zoom: 1, compact: true, essential: true, tight: true, priority: true },
];

function applyStep(node: HTMLElement, step: FitStep, index: number) {
  node.dataset.fitStep = String(index);
  if (step.more) node.dataset.fitMore = 'true';
  else delete node.dataset.fitMore;
  if (step.compact) node.dataset.fitCompact = 'true';
  else delete node.dataset.fitCompact;
  if (step.essential) node.dataset.fitEssential = 'true';
  else delete node.dataset.fitEssential;
  if (step.tight) node.dataset.fitTight = 'true';
  else delete node.dataset.fitTight;
  if (step.priority) node.dataset.fitPriority = 'true';
  else delete node.dataset.fitPriority;
  if (step.zoom < 1) {
    node.style.setProperty('zoom', String(step.zoom));
    node.style.setProperty('--solo-fit-zoom', String(step.zoom));
    node.dataset.fitZoom = 'true';
  } else {
    node.style.removeProperty('zoom');
    node.style.removeProperty('--solo-fit-zoom');
    delete node.dataset.fitZoom;
  }
}

/** True while the content box holds more than it shows. */
function overflows(content: HTMLElement) {
  return content.scrollHeight > content.clientHeight + 1;
}

/** Applies the first step that fits, or the last step when none does. Exported for the unit test. */
export function fitScreen(node: HTMLElement, content: HTMLElement, steps: readonly FitStep[] = FIT_STEPS): number {
  for (let index = 0; index < steps.length; index += 1) {
    applyStep(node, steps[index]!, index);
    if (!overflows(content)) return index;
  }
  return steps.length - 1;
}


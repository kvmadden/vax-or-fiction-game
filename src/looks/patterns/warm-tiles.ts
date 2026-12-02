import { useEffect, useLayoutEffect, useSyncExternalStore } from "react";
import { useLook } from "../look";
import { useQuietViewer } from "./quiet-viewer";
import { warmTopicPatternLayer } from "./TopicPatternSlot";

/**
 * The solo round on screen, for the backdrop plan (backdrop-plan.ts): its statements in the order they are asked, and whether
 * the screen is a question or its reveal. Solo publishes it and the phone's pattern layer reads it. Outside a solo round it is
 * null and every question draws its family's tile as it always has. This file loads with the page, so it holds only the round
 * and never imports the lazy pattern files statically.
 */
export interface SoloBackdropRound {
  statements: readonly (string | null | undefined)[];
  revealing: boolean;
}

let round: SoloBackdropRound | null = null;
const listeners = new Set<() => void>();

function publishRound(next: SoloBackdropRound | null): void {
  if (next === round || (next && round && next.statements === round.statements && next.revealing === round.revealing)) return;
  round = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The solo round on screen, or null outside one, for the phone's pattern layer. */
export function useSoloBackdropRound(): SoloBackdropRound | null {
  return useSyncExternalStore(subscribe, () => round, () => round);
}

/**
 * Publishes a solo round's statements and whether its screen is a reveal, and warms the round's tiles before its questions ask
 * for them (perf pass, 2026-11-12), so a question's engraving is on its first frame rather than fading in late over the words.
 * The tiles warm in the order the round shows them, one at a time, so the next screen's tile is always loaded first. The pattern
 * layer (TopicPattern) is fetched here too, the same chunk the first question would fetch a moment later. It warms only what the
 * page would draw anyway: nothing when the page's patterns are off, or for a viewer who asks for less transparency or forced
 * colours (TopicPatternSlot's own test). `statements` must keep its identity for the round, so a round plans and warms once.
 */
export function useSoloBackdrops(statements: readonly (string | null | undefined)[] | null, revealing: boolean): void {
  const { patterns } = useLook();
  const quiet = useQuietViewer();
  // Before paint, so a question's first frame already has its planned picture.
  useLayoutEffect(() => {
    publishRound(statements && statements.length > 0 ? { statements, revealing } : null);
  }, [statements, revealing]);
  useLayoutEffect(() => () => publishRound(null), []);
  useEffect(() => {
    if (!statements || statements.length === 0 || !patterns || quiet) return;
    void import("./TopicPattern").then((module) => module.warmRound(statements)).catch(() => {
      // Decoration only: each question still asks for its own tile.
    });
  }, [statements, patterns, quiet]);
}

/** The pattern layer's module, fetched and parsed ahead of the first question that draws it (motion pass, 2026-11-12). */
export function warmPatternLayer(): Promise<void> {
  return warmTopicPatternLayer();
}

/**
 * A round's first tile, loaded through the layer's own loader (motion pass, 2026-11-12). Solo calls it on the first sign of a tap
 * on a topic, with the topic's own questions, and waits for it (capped) before the first question paints, so the art is in on
 * that first frame (backgrounds pass, 2026-11-13). A topic's round draws one family, the one most of its questions belong to,
 * so the pool's questions name the same tile the dealt round will.
 */
export function warmFirstBackdrop(statements: readonly (string | null | undefined)[]): Promise<void> {
  if (statements.length === 0) return Promise.resolve();
  return Promise.all([warmTopicPatternLayer(), import("./TopicPattern").then((module) => module.warmRound(statements, 1), () => undefined)]).then(() => undefined);
}

/** Waits for `work`, but never longer than `ms`, and never throws. The art is decoration, so a slow tile must not hold a topic tap hostage. */
export function settleWithin(work: Promise<unknown>, ms: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = window.setTimeout(resolve, ms);
    work.then(() => undefined, () => undefined).then(() => {
      window.clearTimeout(timer);
      resolve();
    });
  });
}

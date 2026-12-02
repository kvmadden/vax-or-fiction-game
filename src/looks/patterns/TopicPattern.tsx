import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { type PatternTile } from "./families";
import { defaultBackdrop, planRound, plannedBackdrop, type Backdrop, type RoundPlan } from "./backdrop-plan";
import { useSoloBackdropRound } from "./warm-tiles";
import "./patterns.css";

/**
 * The topic pattern layer (VOF-94): the question's topic as a soft engraved texture behind every word, on the big
 * screen and on the phone. It reads only the question's statement, so it draws once per question and never with the
 * beat. The tile is a mask in public/pattern-art/<file>.webp and takes its ink and strength from patterns.css, so
 * the tile carries no colour of its own and every look tints it. Which tile, and where it lands, comes from backdrop-plan.ts:
 * in a solo round every question lays its topic's tile at its own placement (its reveal keeps that picture), and everywhere else a question draws its family's tile.
 *
 * This module, its stylesheet and the index of questions load only when a question first needs them (see
 * TopicPatternSlot), and a tile loads only when a question that draws it is asked or its solo round warms it. A tile that is still
 * loading draws nothing and keeps the layer already on screen, so a pattern never pops in half drawn. A tile that
 * will not load, or that has not come within a few seconds, lets the layer on screen leave and leaves the question
 * exactly as it was. The next question asks for the tile again.
 */

/** The big screen, a phone, or the sample question on the setup Look screen (LookSample.tsx). */
type Surface = "stage" | "phone" | "preview";

/** How long a layer takes to arrive and to leave. The big screen keeps its slow, calm arrival. On a phone the art arrives with
 *  its screen, inside the same 200 to 340ms the screen itself moves in, so it never reads as popping in late (motion pass, 2026-11-12). */
const ENTER_MS = 900;
const LEAVE_MS = 420;
const PHONE_ENTER_MS = 340;
const PHONE_LEAVE_MS = 240;
const enterMs = (surface: Surface) => (surface === "phone" ? PHONE_ENTER_MS : ENTER_MS);
const leaveMs = (surface: Surface) => (surface === "phone" ? PHONE_LEAVE_MS : LEAVE_MS);
/** How long a question's tile may take before the layer already on screen leaves without it. The tile still draws if it arrives later. */
const STALL_MS = 2500;

const tileUrl = (tile: string) => `${(import.meta.env?.BASE_URL ?? "/").replace(/\/?$/, "/")}pattern-art/${tile}.webp`;

/** The tiles this page has decoded, by file, so a layer that comes back shows on its first frame. A failure is never remembered. */
const decoded = new Set<string>();
/** The tiles on their way, so two questions asking for one tile in quick succession share one request. */
const inFlight = new Map<string, Promise<boolean>>();

function loadTile(file: string): Promise<boolean> {
  if (decoded.has(file)) return Promise.resolve(true);
  if (typeof Image === "undefined") return Promise.resolve(false);
  const pending = inFlight.get(file);
  if (pending) return pending;
  const request = new Promise<boolean>((resolve) => {
    const image = new Image();
    image.decoding = "async";
    // The layer draws the tile as a CSS mask, and a mask is fetched in CORS mode. A plain Image is not, so the two used to be two
    // requests for one file. Asking the same way lets the mask reuse this download (perf pass, 2026-11-12).
    image.crossOrigin = "anonymous";
    image.onload = () => {
      const ok = image.naturalWidth > 0;
      if (ok) decoded.add(file);
      resolve(ok);
    };
    image.onerror = () => resolve(false);
    image.src = tileUrl(file);
  }).finally(() => {
    inFlight.delete(file);
  });
  inFlight.set(file, request);
  return request;
}

/** The plan of the last solo round asked for, kept while its statements keep their identity, so a round plans once. */
let lastPlan: { statements: readonly (string | null | undefined)[]; plan: RoundPlan } | null = null;
function planFor(statements: readonly (string | null | undefined)[]): RoundPlan {
  if (lastPlan?.statements !== statements) lastPlan = { statements, plan: planRound(statements) };
  return lastPlan.plan;
}

/**
 * Warms the tiles a solo round will draw, in the order it first shows them, one at a time so the first one is never starved by
 * the rest (perf pass, 2026-11-12). A tile warmed here is in `decoded` by the time its screen comes, so its layer draws on that
 * screen's first frame instead of arriving late. `limit` warms only the first few. A tile that fails here is simply asked for
 * again by its question.
 */
export async function warmRound(statements: readonly (string | null | undefined)[], limit = Infinity): Promise<void> {
  const tiles: readonly PatternTile[] = planFor(statements).tiles;
  for (const tile of tiles.slice(0, limit)) await loadTile(tile.file);
}

const reducedMotion = () => typeof window !== "undefined" && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

/** Where a layer stands: drawing now, or leaving while the next one comes in. */
interface Layer {
  id: number;
  backdrop: Backdrop;
  leaving: boolean;
  /** The first layer of a phone screen with its tile already decoded is simply there with its screen, so it has no fade of its own. */
  instant?: boolean;
}

interface PatternLayerProps {
  layer: Layer;
  surface: Surface;
  onGone: (id: number) => void;
}

/**
 * One layer on screen. It fades in when it arrives. When its question has gone it fades out from wherever the fade-in had
 * reached, so a question that is replaced in the middle of its arrival never jumps to full strength on the way out. Both
 * fades are animations of the page's own, not of the stylesheet, because only the page knows how far the first one got.
 * With reduced motion there is no fade at all, and the stylesheet hides a layer that is leaving at once.
 */
const PatternLayer: React.FC<PatternLayerProps> = ({ layer, surface, onGone }) => {
  const node = useRef<HTMLDivElement>(null);
  const arriving = useRef<Animation | null>(null);
  const leaveFrom = useRef<number | null>(null);

  // The arrival starts before the first paint, so the layer is never seen at full strength for a frame.
  useLayoutEffect(() => {
    const element = node.current;
    if (!element || typeof element.animate !== "function" || reducedMotion() || layer.instant) return undefined;
    const easing = getComputedStyle(element).getPropertyValue("--kit-ease").trim() || "ease-out";
    const animation = element.animate([{ opacity: 0 }, { opacity: 1 }], { duration: enterMs(surface), easing });
    arriving.current = animation;
    return () => {
      animation.cancel();
    };
  }, [surface, layer.instant]);

  useLayoutEffect(() => {
    if (!layer.leaving) return undefined;
    const element = node.current;
    let leave: Animation | undefined;
    if (element && typeof element.animate === "function" && !reducedMotion()) {
      // Read once, so the departure always starts from where the arrival had reached, even if this effect ever runs again for the same layer.
      if (leaveFrom.current === null) {
        const reached = Number.parseFloat(getComputedStyle(element).opacity);
        leaveFrom.current = Number.isFinite(reached) ? reached : 1;
      }
      arriving.current?.cancel();
      leave = element.animate([{ opacity: leaveFrom.current }, { opacity: 0 }], { duration: leaveMs(surface), easing: "ease-in", fill: "forwards" });
    }
    const timer = window.setTimeout(() => onGone(layer.id), leaveMs(surface));
    return () => {
      window.clearTimeout(timer);
      leave?.cancel();
    };
  }, [layer.leaving, layer.id, onGone, surface]);

  return (
    <div
      ref={node}
      className="topic-pattern"
      data-family={layer.backdrop.family}
      data-tile={layer.backdrop.tile.file}
      data-placement={layer.backdrop.placement.id}
      data-surface={surface}
      data-leaving={layer.leaving || undefined}
      aria-hidden="true"
    >
      <div className="topic-pattern__hold">
        <div
          className="topic-pattern__tile"
          style={{
            ["--pattern-tile" as string]: `url("${tileUrl(layer.backdrop.tile.file)}")`,
            ["--pattern-scale" as string]: layer.backdrop.tile.scale,
            ["--pattern-zoom" as string]: layer.backdrop.placement.zoom,
            ["--pattern-dx" as string]: layer.backdrop.placement.dx,
            ["--pattern-dy" as string]: layer.backdrop.placement.dy,
            ["--pattern-rotate" as string]: `${layer.backdrop.placement.rotate}deg`,
            ["--pattern-mirror" as string]: layer.backdrop.placement.mirror ? -1 : 1,
          }}
        />
      </div>
    </div>
  );
};

export interface TopicPatternProps {
  surface: Surface;
  /** The question's statement, or nothing between questions. */
  statement?: string | null;
}

export const TopicPattern: React.FC<TopicPatternProps> = React.memo(({ surface, statement }) => {
  // A solo round on the phone plans every screen's picture (backdrop-plan.ts). Anywhere else, or a statement the round does not
  // hold, draws the question's family tile as the layer always has.
  const round = useSoloBackdropRound();
  const planned = surface === "phone" && round ? planFor(round.statements) : null;
  const revealing = Boolean(planned && round?.revealing);
  const wanted = useMemo(
    () => (planned ? plannedBackdrop(planned, statement, revealing) : null) ?? defaultBackdrop(statement),
    [planned, statement, revealing],
  );
  const wantedFile = wanted?.tile.file ?? null;
  const key = statement ?? null;
  // A tile starts loading when a question of its family is asked. The page's record of decoded tiles is read while rendering,
  // so the layer draws on the very frame the tile is ready, and a settled load only asks for a new render.
  const [, announce] = useState(0);
  // The question whose tile would not load or has not come in time. The next question asks for the tile again, so one bad moment
  // on the network costs one question and not the rest of the game, and a tile that arrives late still draws.
  const [gaveUpFor, setGaveUpFor] = useState<string | null>(null);
  useEffect(() => {
    if (!wantedFile || decoded.has(wantedFile)) return undefined;
    let alive = true;
    const stalled = window.setTimeout(() => {
      if (alive) setGaveUpFor(key);
    }, STALL_MS);
    void loadTile(wantedFile).then((ok) => {
      if (!alive) return;
      window.clearTimeout(stalled);
      if (ok) announce((count) => count + 1);
      else setGaveUpFor(key);
    });
    return () => {
      alive = false;
      window.clearTimeout(stalled);
    };
  }, [wantedFile, key]);
  // The picture to draw: null for none (no question, or a tile that will not load), undefined while its tile is still loading.
  const ready = !wanted ? null : decoded.has(wanted.tile.file) ? wanted : gaveUpFor === key ? null : undefined;

  // The layers on screen. A new picture (another tile, or the same tile at another placement) fades in while the one before it
  // fades out, and no picture at all fades the last one out. This is derived from `ready` while rendering, so there is no frame in between.
  const [layers, setLayers] = useState<Layer[]>([]);
  const [shown, setShown] = useState<string | null | undefined>(undefined);
  const readyKey = ready === undefined ? undefined : ready === null ? null : ready.key;
  if (readyKey !== undefined && readyKey !== shown) {
    setShown(readyKey);
    setLayers((current) => {
      const leaving = current.map((layer) => ({ ...layer, leaving: true }));
      return ready ? [...leaving, { id: (current.at(-1)?.id ?? 0) + 1, backdrop: ready, leaving: false, instant: surface === "phone" && current.length === 0 }] : leaving;
    });
  }
  const gone = useCallback((id: number) => setLayers((current) => current.filter((layer) => layer.id !== id)), []);

  return (
    <>
      {layers.map((layer) => (
        <PatternLayer key={layer.id} layer={layer} surface={surface} onGone={gone} />
      ))}
    </>
  );
});

TopicPattern.displayName = "TopicPattern";

export default TopicPattern;

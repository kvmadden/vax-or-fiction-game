import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { SOLO_HOLDS, SOLO_TOPICS, type SoloTopic } from '../data/decks/topics';
import { PhoneScreens, type PhoneLink } from '../phone/PhoneSuite';
import { AudioPlayer } from '../components/AudioPlayer';
import { tapPrimary, tapUi } from '../engine/audio-cues';
import { useAudioStore } from '../engine/audio-store';
import { useGameStore } from '../store/game-store';
import { SoloTopics } from './SoloTopics';
import { SoloSoundToggle } from './SoloSoundToggle';
import {
  SOLO_DEVICE_ID, SOLO_ROOM_ID, dealTopicRound, isolateSoloStore, loadSoloPool, projectSolo, recordSoloVote, revealSoloAnswer, soloOutcomes, soloOutcomesDetailed, soloStep, soloStreak,
  startSoloRound, takeSoloStep, type SoloPool,
} from './solo-game';
import { estimatedPlayableCount, passesSoloPickerGate } from './dealer';
import { readSoloPace, streakTier, type SoloPaceMode } from './pace/soloPace';
import { buildPaceRoundRecap, checkpointIndex, climaxIndex, orderForClimb } from './pace/pace-recap';
import { evaluateBestRound, readPersonalBest, writePersonalBest, type BestComparison, type PersonalBest } from './pace/personal-best';
import { SoloPaceHUD } from './pace/SoloPaceHUD';
import { SoloPaceRecap } from './pace/SoloPaceRecap';
import { perfectRoundTotal } from '../eggs/perfect-round/perfect-round';
import { PerfectRoundReward } from '../eggs/perfect-round/PerfectRoundReward';
import '../styles/solo.css';
import '../styles/solo-formats.css';
import '../eggs/perfect-round/perfect-round-reward.css';
import { useSoloBackdrops, warmFirstBackdrop, warmPatternLayer, settleWithin } from '../looks/patterns/warm-tiles';
import { useLook } from '../looks/look';
import { useQuietViewer } from '../looks/patterns/quiet-viewer';
import { withViewTransition } from '../ui/view-transition';

// Solo play (VOF-44): one person, the game store running in this page, the phone screens fed straight from it. There is
// no room, no relay and no presentation, so nothing here opens a connection. PresentationSuite is never mounted.

interface SoloRound { topic: SoloTopic; pool: SoloPool; ids: string[] }

const STEP_LABELS = { next: 'Next question', score: 'See your score' } as const;

/** How long a tapped answer holds its highlight before the reveal (2026-11-12). Short enough to read as one gesture. */
const SOLO_PICK_HOLD_MS = 180;
/** The longest a topic tap waits for its first tile before the first question paints without it (decoration never holds a tap hostage). */
const FIRST_ART_WAIT_MS = 900;

// 9.2's ten-question gate: a topic with too few playable questions stays off the picker. Static, so it costs
// nothing to compute up front -- see dealer.ts's estimatedPlayableCount for the one-question overcount this can
// carry, which never flips the gate given today's margins.
// /play's first screen rises in once as the page loads (motion pass, 2026-11-12, src/styles/view-transitions.css).
if (typeof document !== 'undefined') {
  const root = document.documentElement;
  root.classList.add('vof-page-in');
  window.setTimeout(() => root.classList.remove('vof-page-in'), 700);
}

const PICKER_TOPICS = SOLO_TOPICS.filter((topic) => passesSoloPickerGate(topic.id, estimatedPlayableCount(topic.picks, SOLO_HOLDS)));

export const SoloSuite: React.FC = () => {
  // The store is isolated once, on the solo path only, before anything reads it.
  useState(isolateSoloStore);
  // The pace is read once, from the URL that opened the page (VOF-W7, 2026-09-27). Switching it mid-session
  // would leave a round half-built for a shape it did not start in, so a new pace always means a fresh /play.
  const [pace] = useState<SoloPaceMode>(() => readSoloPace());
  const [round, setRound] = useState<SoloRound | null>(null);
  // A topic's play count and every order dealt so far, both for this page visit only (9.4, 9.5): play 0 is a
  // topic's first play, play 1 its second (twins swap in, a fresh order), and so on. The full history, not just
  // the last order, lets a short topic's replay cycle avoid repeating any earlier order, not only the one right
  // before it. Never persisted across a reload.
  const [playIndex, setPlayIndex] = useState<Record<string, number>>({});
  const [orderHistory, setOrderHistory] = useState<Record<string, string[][]>>({});
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const state = useGameStore((current) => current);
  const view = useMemo(() => projectSolo(state), [state]);
  const lastTap = useRef(0);
  // The one button changes its job in place, so a double tap would otherwise take two steps and skip a screen. A second
  // tap within 300ms is the same gesture, and no one reads a new screen that fast.
  const tap = (action: () => void, cue: 'ui' | 'primary' = 'ui') => () => {
    const now = performance.now();
    if (now - lastTap.current < 300) return;
    lastTap.current = now;
    if (cue === 'primary') tapPrimary();
    else tapUi();
    action();
  };

  const deal = (topic: SoloTopic, pool: SoloPool) => {
    // A fresh round's own Best write has not run yet, so the last round's failure (if any) must not flash
    // "can't save" for the one frame before this round's own effect (below) corrects it.
    setBestSaveFailed(false);
    const index = playIndex[topic.id] ?? 0;
    // A round always deals the whole topic (VOF-68): dealTopicRound handles the twin-swap, fresh opening and
    // final order history. Climb's level order runs inside that history check, so a later sort cannot repeat a round.
    const finalOrder = pace === 'climb'
      ? (ids: readonly string[]) => orderForClimb(ids, pool.questions, pool.meta)
      : undefined;
    const dealtIds = dealTopicRound(pool, index, orderHistory[topic.id] ?? [], finalOrder);
    // The round is what the store loaded, so the play count only advances for a round that actually started.
    const ids = startSoloRound(pool, dealtIds);
    if (ids.length === 0) {
      setRound(null);
      setError("That topic didn't load. Try another one.");
      return null;
    }
    setPlayIndex((current) => ({ ...current, [topic.id]: index + 1 }));
    setOrderHistory((current) => ({ ...current, [topic.id]: [...(current[topic.id] ?? []), ids] }));
    setRound({ topic, pool, ids });
    setError(null);
    return ids;
  };
  // A topic's pool and its first tile start loading on the first sign of a tap (finger down, hover, focus), and the tap itself waits
  // for them, capped, before the first question paints. So the first question is drawn with its art on its first frame instead of
  // bare with the art fading in over the words (backgrounds pass, 2026-11-13).
  const { patterns } = useLook();
  const quietViewer = useQuietViewer();
  const drawsArt = patterns && !quietViewer;
  const prepared = useRef(new Map<string, Promise<SoloPool>>());
  const prepare = (topic: SoloTopic): Promise<SoloPool> => {
    let pending = prepared.current.get(topic.id);
    if (!pending) {
      pending = loadSoloPool(topic).then((pool) => {
        if (drawsArt) {
          const byId = new Map(pool.questions.map((question) => [question.id, question.statement]));
          void warmFirstBackdrop(pool.sequence.map((id) => byId.get(id)));
        }
        return pool;
      });
      prepared.current.set(topic.id, pending);
      // A failed load is not remembered, so the next tap tries again.
      pending.catch(() => prepared.current.delete(topic.id));
    }
    return pending;
  };
  const dealInView = (topic: SoloTopic, pool: SoloPool) => {
    withViewTransition(() => {
      deal(topic, pool);
    });
  };
  const open = async (topic: SoloTopic) => {
    tapUi();
    setLoadingId(topic.id);
    setError(null);
    try {
      const pool = await prepare(topic);
      if (drawsArt) {
        const byId = new Map(pool.questions.map((question) => [question.id, question.statement]));
        await settleWithin(warmFirstBackdrop(pool.sequence.map((id) => byId.get(id))), FIRST_ART_WAIT_MS);
      }
      // Motion pass (2026-11-12): every solo step is one view transition where the browser has them (ui/view-transition.ts).
      dealInView(topic, pool);
    } catch {
      // Browsers may keep a failed dynamic import cached for this page, even after reconnecting.
      // The picker's Try again control starts a fresh page so the deck can be requested again.
      setError("That topic didn't load. Check your connection, then choose Try again to reload.");
    } finally {
      setLoadingId(null);
    }
  };

  // Best's own target: the stored best for this topic and round length, read once when the round starts, never
  // rewritten while it plays. What Best's live HUD shows, and the value the closing payoff compares this round
  // against. Keyed by round length too (9.6), so a short, growing topic's best is never compared with a full one.
  const bestTarget: PersonalBest | null = useMemo(() => (pace === 'best' && round ? readPersonalBest(round.topic.id, round.ids.length) : null), [pace, round]);

  // The round-end payoff (Run, Climb, Best): computed during render, straight from the round that just closed, so
  // the recap is ready on the very first paint of the closing screen -- no one-render-late flash of the default
  // closing before this replaces it. Best's own comparison is pure too, straight from bestTarget: it decides
  // whether this round *should* overwrite the stored best, but never touches storage itself.
  const payoff = useMemo(() => {
    if (pace === 'today' || !round || state.phase !== 'closing') return null;
    const detailed = soloOutcomesDetailed(state, round.pool, round.ids);
    const recap = buildPaceRoundRecap(detailed, pace === 'climb' ? round.ids.length - 1 : undefined);
    const best = pace === 'best' ? evaluateBestRound(bestTarget, { score: recap.points, correct: recap.correct, total: recap.total }) : undefined;
    return { outcomes: detailed.map((entry) => entry.isRight), recap, best };
  }, [pace, round, state, bestTarget]);

  // The one side effect Best needs: writing a round that should overwrite the target, exactly once a round. A
  // fresh round always carries a new `round.ids` array, so the ref can never mistake it for one already written.
  // If the write itself fails (storage blocked), the recap says so plainly instead of claiming a save that
  // never landed.
  const [bestSaveFailed, setBestSaveFailed] = useState(false);
  const savedRoundRef = useRef<string[] | null>(null);
  useEffect(() => {
    if (!round || !payoff?.best?.shouldSave || savedRoundRef.current === round.ids) return;
    savedRoundRef.current = round.ids;
    setBestSaveFailed(!writePersonalBest(round.topic.id, round.ids.length, payoff.best.best));
  }, [round, payoff]);
  const best: BestComparison | undefined = payoff?.best && { ...payoff.best, saved: payoff.best.shouldSave && !bestSaveFailed };

  // The next topic to suggest at a pace round's close: the next one in the picker's own list, wrapping around.
  // Computed unconditionally (never after the early return below) so every render calls the same hooks in the
  // same order, whether or not a round is open yet.
  const nextTopic = useMemo(() => {
    if (!round) return null;
    const index = PICKER_TOPICS.findIndex((topic) => topic.id === round.topic.id);
    return index < 0 || PICKER_TOPICS.length < 2 ? null : (PICKER_TOPICS[(index + 1) % PICKER_TOPICS.length] ?? null);
  }, [round]);

  // The answer a finger is on (2026-11-12): caught at the document before React's own handler, so the pick can light
  // up for a beat before the reveal replaces it.
  const pickedRef = useRef<Element | null>(null);
  // Bumped whenever a round starts or ends, so an answer still waiting on its beat never lands in another round.
  const roundToken = useRef(0);
  useEffect(() => { roundToken.current += 1; }, [round]);
  useEffect(() => {
    const catchPick = (event: Event) => {
      pickedRef.current = event.target instanceof Element ? event.target.closest('[data-choice], [data-action="submit-order"]') : null;
    };
    document.addEventListener('click', catchPick, true);
    return () => document.removeEventListener('click', catchPick, true);
  }, []);
  // The verdict lands in the hand too: a short buzz for right, a double for missed, where the phone can buzz. iOS Safari
  // has no navigator.vibrate, so there it is simply skipped.
  const revealKey = state.phase === 'explaining' ? view.roomState.questionData?.questionInstanceId ?? null : null;
  const revealRight = view.attendeeState?.result?.isCorrect ?? null;
  useEffect(() => {
    if (!revealKey || revealRight === null) return;
    const vibrate = typeof navigator !== 'undefined' ? navigator.vibrate?.bind(navigator) : undefined;
    try { vibrate?.(revealRight ? 12 : [18, 60, 18]); } catch { /* a blocked buzz is no loss */ }
  }, [revealKey, revealRight]);
  // Perf pass (2026-11-12): the round's pattern tiles load while its first question is read, not as each question shows. The
  // round's statements and whether this screen is a reveal also pick every screen's picture, so none repeats back to back.
  const roundStatements = useMemo(() => {
    if (!round) return null;
    const byId = new Map(round.pool.questions.map((question) => [question.id, question.statement]));
    return round.ids.map((id) => byId.get(id));
  }, [round]);
  useSoloBackdrops(roundStatements, state.phase === 'revealed' || state.phase === 'explaining');
  // The pattern layer's module is the first question's biggest fetch and parse. It loads while the topic list is read,
  // once the page is idle, so the first question never waits on it (motion pass, 2026-11-12). It draws nothing by itself.
  useEffect(() => {
    const w = window as Window & { requestIdleCallback?: (cb: () => void, options?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
    const warm = () => { void warmPatternLayer(); };
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(warm, { timeout: 3000 });
      return () => w.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(warm, 1200);
    return () => window.clearTimeout(timer);
  }, []);

  if (!round) return <><AudioPlayer solo idle /><SoloTopics topics={PICKER_TOPICS} loadingId={loadingId} error={error} onOpen={open} onIntent={(topic) => { void prepare(topic).catch(() => undefined); }} /></>;

  const link: PhoneLink = {
    roomState: view.roomState,
    attendeeState: view.attendeeState,
    connectionStatus: 'connected',
    error,
    pending: false,
    votePending: false,
    join: () => {},
    // A solo tap reveals right away (VOF-W7, 2026-09-27): the vote and its reveal are one gesture, so nobody
    // sees the room's "Your answer is in" screen or a "Change answer" step for one player alone. The same
    // 300ms guard the footer's one button uses covers this too: PhoneVote's own choice buttons carry no
    // debounce of their own, so a genuine double tap (or a test's dblclick) would otherwise record a vote,
    // reveal it, and immediately ADVANCE a second time, skipping straight past the reason.
    // The pick lights up for a beat (SOLO_PICK_HOLD_MS) before the reveal, so the player sees their own choice land
    // (2026-11-12). Nothing in the game moves during that beat, so no room state can show, and the debounce is taken
    // at the tap itself so a second tap inside the beat is still the same gesture. Reduced motion reveals at once.
    sendVote: (choice, conviction) => {
      const now = performance.now();
      if (now - lastTap.current < 300) return;
      lastTap.current = now;
      const token = roundToken.current;
      const questionId = view.roomState.questionData?.questionInstanceId;
      const picked = pickedRef.current;
      picked?.setAttribute('data-solo-picked', 'true');
      const commit = () => {
        picked?.removeAttribute('data-solo-picked');
        const current = projectSolo(useGameStore.getState());
        if (token !== roundToken.current || current.roomState.questionData?.questionInstanceId !== questionId) return;
        const recorded = recordSoloVote(current, choice, conviction);
        setError(recorded ? null : "That answer didn't save. Try it again.");
        if (recorded) withViewTransition(revealSoloAnswer);
        else lastTap.current = 0;
      };
      const reduced = typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
      if (reduced) commit();
      else window.setTimeout(commit, SOLO_PICK_HOLD_MS);
    },
    sendReaction: () => {},
    sendPrediction: () => {},
    retry: () => setError(null),
  };
  const leave = () => withViewTransition(() => {
    // Nothing from the round plays on under the topics: its sting stops here, and AudioPlayer's idle fades the bed.
    useAudioStore.getState().stopSfx({ keep: ['ui-tap'] });
    setRound(null);
    setError(null);
  }, 'back');

  // The bar holds only the next step, or the two ways on at the close. The way back to the topics lives in the header,
  // so no screen shows a lone button in the bar.
  let controls: React.ReactNode = null;
  const backToTopics = leave;
  if (state.phase === 'closing') {
    // Another round deals the whole topic again (VOF-68): the second-play rule swaps twins in and opens fresh.
    controls = <>
      <button type="button" className="solo-controls__primary" data-action="solo-play-again" onClick={tap(() => dealInView(round.topic, round.pool), 'primary')}>
        Play again
      </button>
      <button type="button" className="solo-controls__secondary" data-action="solo-topics" onClick={tap(backToTopics)}>More topics</button>
    </>;
  } else {
    const step = soloStep(state, view);
    if (step) controls = <button type="button" className="solo-controls__primary" data-action="solo-next" data-step={step} onClick={tap(() => withViewTransition(() => takeSoloStep(step)), 'primary')}>{STEP_LABELS[step]}</button>;
  }
  // The sound switch rides in the header, so it is on every solo screen, question and transition included (2026-11-13).
  // Solo has no stage to count the round, so its header does (Kevin, 2026-09-15, a solo-only exception to VOF-05). Under
  // 390px it shows 2/8 instead of 2 of 8, so the count keeps its room (Kevin, 2026-09-15).
  const position = state.phase !== 'closing' ? view.roomState.questionData : null;
  // Run's screen rises with the streak, and the shell carries the tier so solo.css can brighten it (never
  // touching the shared PhoneVote/PhoneReveal chrome those styles live in). Climb's checkpoint and climax are
  // 1-based positions in this round, from its own kind-escalating order.
  const streak = pace === 'run' ? soloStreak(state) : 0;
  const shellClassName = pace === 'run' ? `solo-streak-tier-${streakTier(streak)}` : undefined;
  const checkpointAt = pace === 'climb' ? checkpointIndex(round.ids.length) + 1 : null;
  const climaxAt = pace === 'climb' ? climaxIndex(round.ids.length) + 1 : null;
  const paceReadout = pace === 'today' ? null : <SoloPaceHUD pace={pace} streak={streak} position={position} checkpointAt={checkpointAt} climaxAt={climaxAt} target={bestTarget} />;
  // The pace readout (Run's streak, Climb's flags, Best's target) rides inside the header beside the count, and the topic
  // takes a row of its own, so a long topic name never has to share its line with the readout.
  const header = <div className={paceReadout ? 'solo-header' : 'solo-header solo-header--bare'} data-role="solo-header">
    {paceReadout ? <span className="solo-header__pace">{paceReadout}</span> : null}
    <span className="solo-header__topic">{round.topic.label}</span>
    {position ? <span className="solo-header__progress" data-role="solo-progress">
      <span className="sr-only">{`Question ${position.number} of ${position.total}`}</span>
      <span className="solo-header__count" data-form="full" aria-hidden="true">{position.number} of {position.total}</span>
      <span className="solo-header__count" data-form="short" aria-hidden="true">{position.number}/{position.total}</span>
    </span> : null}
    {position ? <span className="solo-progress-bar" data-role="solo-progress-bar" aria-hidden="true"
      style={{ '--solo-progress': String(Math.min(1, position.number / Math.max(1, position.total))) } as React.CSSProperties} /> : null}
    <SoloSoundToggle className="solo-header__sound" />
    <button type="button" className="solo-header__leave" data-action="solo-leave" aria-label="Topics" title="Topics" onClick={tap(backToTopics)}>
      <X size={20} aria-hidden="true" />
    </button>
  </div>;

  const closingPayoffReady = pace !== 'today' && state.phase === 'closing' && payoff !== null;
  // A perfect round earns the reward on every pace, today's plain close and the pace recaps alike, judged on the
  // very outcomes that close's own strip draws: the pace payoff's on Run, Climb and Best, the store's on today's.
  const roundOutcomes = soloOutcomes(state);
  const closingOutcomes = state.phase === 'closing' ? roundOutcomes : undefined;
  const stripOutcomes = closingPayoffReady ? payoff!.outcomes : closingOutcomes;
  const perfectTotal = stripOutcomes ? perfectRoundTotal(stripOutcomes) : null;
  const reward = perfectTotal === null ? undefined : <PerfectRoundReward total={perfectTotal} />;

  return <><AudioPlayer solo /><PhoneScreens link={link} roomId={SOLO_ROOM_ID} deviceId={SOLO_DEVICE_ID} solo headerActions={header}
    shellClassName={shellClassName}
    soloOutcomes={roundOutcomes}
    soloReward={reward}
    soloClosingContent={closingPayoffReady ? <SoloPaceRecap pace={pace} outcomes={payoff!.outcomes} recap={payoff!.recap} best={best} nextTopic={nextTopic} reward={reward}
      // Play <topic> is a control like any other footer button: it shares the same 300ms debounce.
      onPlayNext={(topic) => tap(() => { open(topic); }, 'primary')()} /> : undefined}
    footer={controls ? <nav className="solo-controls" data-role="solo-controls" aria-label="Solo game">{controls}</nav> : undefined} /></>;
};

export default SoloSuite;

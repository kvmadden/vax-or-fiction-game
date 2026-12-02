import React, { useEffect, useMemo, useRef } from 'react';
import { resolveBundledDeck } from '../data/decks';
import { useGameStore } from '../store/game-store';
import { buildDebrief } from './debrief-model';
import { useDebriefOpen } from './debrief-open';
import { DebriefView } from './DebriefView';
import { buildRoomResults } from './room-results';
import './debrief.css';

/**
 * The live facilitator debrief, over the closing screen in the host tab. It reads the room from memory: the run and
 * the per-question tallies the host store already keeps. It stores nothing and sends nothing. Presenter keys stop at
 * this layer, so an arrow or a space here never moves the show underneath.
 */
export const LiveDebrief: React.FC = () => {
  const open = useDebriefOpen((state) => state.open);
  const setOpen = useDebriefOpen((state) => state.setOpen);
  const phase = useGameStore((state) => state.phase);
  const run = useGameStore((state) => state.run);
  const tallies = useGameStore((state) => state.roomStats?.questions);
  // The deck the host picked, as Closing.tsx reads it. session.deckId starts as a placeholder and is not the pick.
  const deckId = useGameStore((state) => state.selectedDeckId ?? state.deckId ?? 'vax-or-fiction');
  const overlayRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open && phase !== 'closing') setOpen(false);
  }, [open, phase, setOpen]);
  useEffect(() => {
    if (open) overlayRef.current?.focus();
  }, [open]);

  const model = useMemo(() => {
    if (!open) return null;
    const id = String(deckId || 'vax-or-fiction');
    const results = buildRoomResults(id, run, tallies);
    return buildDebrief({ deckId: id, deck: resolveBundledDeck(id), run, results });
  }, [open, deckId, run, tallies]);

  if (!open || !model) return null;
  return (
    <div
      ref={overlayRef}
      className="debrief-overlay"
      data-role="live-debrief"
      role="dialog"
      aria-modal="true"
      aria-label="Team debrief"
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key === 'Escape') return;
        event.stopPropagation();
      }}
    >
      <DebriefView model={model} onClose={() => setOpen(false)} />
    </div>
  );
};

export default LiveDebrief;

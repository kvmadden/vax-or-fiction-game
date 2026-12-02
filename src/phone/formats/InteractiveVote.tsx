// Solo's interactive answer formats (Kevin, 2026-11-12: "I want a fun variety of question types that are fun to interact
// with."). Each one turns a gesture into the same choice token its kind already scores, then hands it to PhoneVote's own
// submit path, so the reveal, the points and the right and wrong sounds are the ones every other question uses.
// Every gesture has a tap or keyboard route, every target is at least 44px, and reduced motion drops the travel.
import React, { useMemo, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import type { PublicQuestion } from '../../network/protocol';
import { keepCompounds } from '../keep-compounds';
import { cuePhoneChrome } from '../phone-vote-utils';
import {
  matchChoice, matchDisplayOrder, pairUp, rememberSlide, slideTicks, sortChoice, swipeDecision, swipeTilt, withUnit,
} from './format-logic';

interface FormatProps {
  question: PublicQuestion;
  disabled: boolean;
  onChoose: (token: string) => void;
}

const FLY_MS = 240;

/** Swipe it: a card swiped right for fact or left for fiction. The two buttons under it do the same. */
export const SwipeVote: React.FC<FormatProps & { statement: string }> = ({ question, statement, disabled, onChoose }) => {
  const reduceMotion = useReducedMotion();
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [flying, setFlying] = useState<'true' | 'false' | null>(null);
  const start = useRef<{ x: number; t: number; id: number } | null>(null);
  const last = useRef<{ x: number; t: number }>({ x: 0, t: 0 });

  const commit = (token: 'true' | 'false') => {
    if (disabled || flying) return;
    setFlying(token);
    setDragging(false);
    if (reduceMotion) {
      onChoose(token);
      return;
    }
    setDx(token === 'true' ? window.innerWidth : -window.innerWidth);
    window.setTimeout(() => onChoose(token), FLY_MS);
  };
  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || flying) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    start.current = { x: event.clientX, t: event.timeStamp, id: event.pointerId };
    last.current = { x: event.clientX, t: event.timeStamp };
    setDragging(true);
  };
  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!start.current || start.current.id !== event.pointerId) return;
    last.current = { x: event.clientX, t: event.timeStamp };
    setDx(event.clientX - start.current.x);
  };
  const onPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!start.current || start.current.id !== event.pointerId) return;
    const travelled = event.clientX - start.current.x;
    const elapsed = Math.max(1, event.timeStamp - start.current.t);
    start.current = null;
    const decision = swipeDecision(travelled, travelled / elapsed);
    if (decision) commit(decision);
    else {
      setDragging(false);
      setDx(0);
    }
  };
  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'ArrowRight') { event.preventDefault(); commit('true'); }
    if (event.key === 'ArrowLeft') { event.preventDefault(); commit('false'); }
  };
  const lean = dx > 24 ? 'fact' : dx < -24 ? 'fiction' : 'none';
  const strength = Math.min(1, Math.abs(dx) / 120);
  const style: React.CSSProperties = reduceMotion
    ? {}
    : {
      transform: `translateX(${dx}px) rotate(${swipeTilt(dx)}deg)`,
      transition: dragging ? 'none' : `transform ${flying ? FLY_MS : 320}ms ${flying ? 'cubic-bezier(.4,0,1,1)' : 'cubic-bezier(.34,1.56,.64,1)'}`,
    };
  return <div className="fmt-swipe" data-role="swipe-format">
    <div
      className="fmt-swipe__card"
      data-role="swipe-card"
      data-lean={lean}
      data-flying={flying ?? undefined}
      role="group"
      tabIndex={0}
      aria-label={`${statement}. Swipe right or press the right arrow for fact. Swipe left or press the left arrow for fiction.`}
      style={{ ...style, ['--fmt-lean' as string]: String(strength) }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onKeyDown={onKeyDown}
    >
      <span className="fmt-swipe__stamp fmt-swipe__stamp--fact" aria-hidden="true">Fact</span>
      <span className="fmt-swipe__stamp fmt-swipe__stamp--fiction" aria-hidden="true">Fiction</span>
      <p className="fmt-swipe__text" aria-hidden="true">{keepCompounds(statement)}</p>
      <p className="fmt-swipe__hint" aria-hidden="true"><ArrowLeft size={16} /> Fiction · Fact <ArrowRight size={16} /></p>
    </div>
    <div className="fmt-swipe__buttons">
      <button type="button" className="fmt-btn fmt-btn--fiction" data-action="vote-false" data-choice="false" disabled={disabled || Boolean(flying)} onClick={() => commit('false')}>
        <ArrowLeft size={20} aria-hidden="true" /> Fiction
      </button>
      <button type="button" className="fmt-btn fmt-btn--fact" data-action="vote-true" data-choice="true" disabled={disabled || Boolean(flying)} onClick={() => commit('true')}>
        Fact <ArrowRight size={20} aria-hidden="true" />
      </button>
    </div>
    <span className="sr-only" data-question-id={question.id} />
  </div>;
};

/** Sort it: drag each chip into one of two buckets, or tap a chip and then tap a bucket. */
export const SortVote: React.FC<FormatProps> = ({ question, disabled, onChoose }) => {
  const config = question.sort!;
  const reduceMotion = useReducedMotion();
  const [placement, setPlacement] = useState<(0 | 1 | null)[]>(() => config.items.map(() => null));
  const [selected, setSelected] = useState<number | null>(null);
  const [drag, setDrag] = useState<{ index: number; dx: number; dy: number; over: 0 | 1 | null } | null>(null);
  const [announce, setAnnounce] = useState('');
  const pointer = useRef<{ index: number; x: number; y: number; id: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const bucketRefs = [useRef<HTMLButtonElement>(null), useRef<HTMLButtonElement>(null)];
  const choice = sortChoice(placement);
  const displayOrder = useMemo(() => matchDisplayOrder(config.items.length, question.id), [config.items.length, question.id]);

  const bucketAt = (x: number, y: number): 0 | 1 | null => {
    for (const bucket of [0, 1] as const) {
      const rect = bucketRefs[bucket]?.current?.getBoundingClientRect();
      if (rect && x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) return bucket;
    }
    return null;
  };
  const place = (index: number, bucket: 0 | 1 | null) => {
    setPlacement((current) => current.map((value, at) => (at === index ? bucket : value)));
    setSelected(null);
    cuePhoneChrome();
    setAnnounce(bucket === null ? `${config.items[index]} is back in the pile` : `${config.items[index]} sorted into ${config.buckets[bucket]}`);
  };
  const tapChip = (index: number) => {
    if (disabled) return;
    cuePhoneChrome();
    setSelected((current) => (current === index ? null : index));
  };
  const tapBucket = (bucket: 0 | 1) => {
    if (disabled || selected === null) return;
    place(selected, bucket);
  };
  const onPointerDown = (index: number) => (event: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled || event.button > 0) return;
    pointer.current = { index, x: event.clientX, y: event.clientY, id: event.pointerId, moved: false };
  };
  const onPointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    const start = pointer.current;
    if (!start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (!start.moved && Math.hypot(dx, dy) < 8) return;
    if (!start.moved) {
      start.moved = true;
      event.currentTarget.setPointerCapture?.(event.pointerId);
    }
    setDrag({ index: start.index, dx, dy, over: bucketAt(event.clientX, event.clientY) });
  };
  const onPointerUp = (event: React.PointerEvent<HTMLButtonElement>) => {
    const start = pointer.current;
    pointer.current = null;
    if (!start || start.id !== event.pointerId || !start.moved) return;
    // A drag ends here, and the click that follows is swallowed so it never doubles as a tap.
    event.preventDefault();
    const bucket = bucketAt(event.clientX, event.clientY);
    setDrag(null);
    suppressClick.current = true;
    if (bucket !== null) place(start.index, bucket);
  };
  const onClick = (index: number) => () => {
    if (suppressClick.current) { suppressClick.current = false; return; }
    tapChip(index);
  };

  const chip = (index: number, where: 'pile' | 'bucket') => {
    const dragged = drag?.index === index;
    return <button
      key={index}
      type="button"
      className="fmt-chip"
      data-role="sort-chip"
      data-index={index}
      data-where={where}
      data-selected={selected === index ? 'true' : undefined}
      data-dragging={dragged ? 'true' : undefined}
      aria-pressed={selected === index}
      aria-label={`${config.items[index]}${where === 'bucket' ? `, in ${config.buckets[placement[index] as 0 | 1]}` : ''}`}
      disabled={disabled}
      style={dragged ? { transform: `translate(${drag.dx}px, ${drag.dy}px) ${reduceMotion ? '' : 'rotate(-2deg) scale(1.04)'}` } : undefined}
      onPointerDown={onPointerDown(index)}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => { pointer.current = null; setDrag(null); }}
      onClick={onClick(index)}
    >{keepCompounds(config.items[index]!)}</button>;
  };
  // The pile shows the items shuffled (stable per question), so the authored order never hints at the answer.
  const pile = displayOrder.filter((index) => placement[index] === null);
  return <div className="fmt-sort" data-role="sort-format" data-selecting={selected !== null ? 'true' : undefined}>
    <div className="fmt-sort__pile" data-role="sort-pile" data-empty={pile.length === 0 ? 'true' : undefined}>
      {pile.map((index) => chip(index, 'pile'))}
    </div>
    <div className="fmt-sort__buckets">
      {([0, 1] as const).map((bucket) => <div key={bucket} className="fmt-bucket" data-bucket={bucket} data-over={drag?.over === bucket ? 'true' : undefined}>
        <button
          ref={bucketRefs[bucket]}
          type="button"
          className="fmt-bucket__target"
          data-role="sort-bucket"
          data-bucket={bucket}
          aria-label={selected !== null ? `Put ${config.items[selected]} in ${config.buckets[bucket]}` : `${config.buckets[bucket]} bucket`}
          disabled={disabled}
          onClick={() => tapBucket(bucket)}
        ><span className="fmt-bucket__label">{config.buckets[bucket]}</span></button>
        <div className="fmt-bucket__items">{config.items.map((_, index) => index).filter((index) => placement[index] === bucket).map((index) => chip(index, 'bucket'))}</div>
      </div>)}
    </div>
    <p className="sr-only" aria-live="polite">{announce}</p>
    <button type="button" className="fmt-lock" data-action="submit-sort" disabled={disabled || !choice} onClick={() => choice && onChoose(choice)}>
      {choice ? 'Lock it in' : `Sort ${pile.length} more`}
    </button>
  </div>;
};

/** Match it: tap one item on the left, then its partner on the right. Each pair takes its own color. */
export const MatchVote: React.FC<FormatProps> = ({ question, disabled, onChoose }) => {
  const { lefts, rights } = question.match!;
  const order = useMemo(() => matchDisplayOrder(rights.length, question.id), [rights.length, question.id]);
  const [pairs, setPairs] = useState<(number | null)[]>(() => lefts.map(() => null));
  const [activeLeft, setActiveLeft] = useState<number | null>(null);
  const [activeRight, setActiveRight] = useState<number | null>(null);
  const [announce, setAnnounce] = useState('');
  const choice = matchChoice(pairs);
  const pairNumber = (left: number) => pairs.slice(0, left + 1).filter((value) => value !== null).length;
  const link = (left: number, right: number) => {
    setPairs((current) => pairUp(current, left, right));
    setActiveLeft(null);
    setActiveRight(null);
    cuePhoneChrome();
    setAnnounce(`${lefts[left]} matched with ${rights[right]}`);
  };
  const tapLeft = (left: number) => {
    if (disabled) return;
    if (activeRight !== null) { link(left, activeRight); return; }
    cuePhoneChrome();
    if (pairs[left] !== null) setPairs((current) => current.map((value, index) => (index === left ? null : value)));
    setActiveLeft((current) => (current === left ? null : left));
  };
  const tapRight = (right: number) => {
    if (disabled) return;
    if (activeLeft !== null) { link(activeLeft, right); return; }
    cuePhoneChrome();
    const owner = pairs.indexOf(right);
    if (owner >= 0) setPairs((current) => current.map((value, index) => (index === owner ? null : value)));
    setActiveRight((current) => (current === right ? null : right));
  };
  return <div className="fmt-match" data-role="match-format">
    <div className="fmt-match__grid">
      <div className="fmt-match__col">
        {lefts.map((text, left) => {
          const paired = pairs[left] !== null;
          return <button key={left} type="button" className="fmt-match__item" data-role="match-left" data-index={left}
            data-pair={paired ? pairs[left] : undefined} data-active={activeLeft === left ? 'true' : undefined}
            aria-pressed={activeLeft === left} disabled={disabled}
            aria-label={paired ? `${text}, matched with ${rights[pairs[left]!]}` : text}
            onClick={() => tapLeft(left)}>
            <span className="fmt-match__badge" aria-hidden="true">{paired ? pairNumber(left) : ''}</span>
            <span>{keepCompounds(text)}</span>
          </button>;
        })}
      </div>
      <div className="fmt-match__col">
        {order.map((right) => {
          const owner = pairs.indexOf(right);
          return <button key={right} type="button" className="fmt-match__item fmt-match__item--right" data-role="match-right" data-index={right}
            data-pair={owner >= 0 ? right : undefined} data-active={activeRight === right ? 'true' : undefined}
            aria-pressed={activeRight === right} disabled={disabled}
            aria-label={owner >= 0 ? `${rights[right]}, matched with ${lefts[owner]}` : rights[right]}
            onClick={() => tapRight(right)}>
            <span className="fmt-match__badge" aria-hidden="true">{owner >= 0 ? pairNumber(owner) : ''}</span>
            <span>{keepCompounds(rights[right]!)}</span>
          </button>;
        })}
      </div>
    </div>
    <p className="sr-only" aria-live="polite">{announce}</p>
    <button type="button" className="fmt-lock" data-action="submit-match" disabled={disabled || !choice} onClick={() => choice && onChoose(choice)}>
      {choice ? 'Lock it in' : `${pairs.filter((value) => value === null).length} left to match`}
    </button>
  </div>;
};

/** Slide it: drag to a best guess on a slider that snaps to ticks, then lock it in. */
export const SlideVote: React.FC<FormatProps> = ({ question, disabled, onChoose }) => {
  const ticks = useMemo(() => slideTicks(question.options), [question.options]);
  const [index, setIndex] = useState(() => Math.floor((ticks.length - 1) / 2));
  const [touched, setTouched] = useState(false);
  const tick = ticks[index];
  if (!tick) return <p className="answer-dock__status">Waiting for the slider.</p>;
  const label = withUnit(tick.value, question.unit);
  const first = ticks[0]!;
  const lastTick = ticks.at(-1)!;
  const move = (next: number) => {
    if (next === index) return;
    setIndex(next);
    setTouched(true);
    // A soft click on each snap, the way a dial clicks.
    try { navigator.vibrate?.(6); } catch { /* unavailable by policy */ }
  };
  return <div className="fmt-slide" data-role="slide-format" style={{ ['--fmt-pos' as string]: String(tick.position) }}>
    <p className="fmt-slide__value" data-role="slide-value" data-touched={touched ? 'true' : 'false'} aria-hidden="true">
      <span key={index} className="fmt-slide__number">{label}</span>
    </p>
    <div className="fmt-slide__rail">
      <div className="fmt-slide__ticks" aria-hidden="true">
        {ticks.map((entry, at) => <span key={at} className="fmt-slide__tick" data-edge={entry.edge ? 'true' : undefined} data-on={at <= index ? 'true' : undefined} style={{ left: `${entry.position * 100}%` }} />)}
      </div>
      <input
        type="range"
        className="fmt-slide__input"
        data-role="slide-input"
        min={0}
        max={ticks.length - 1}
        step={1}
        value={index}
        disabled={disabled}
        aria-label="Your estimate"
        aria-valuetext={label}
        onChange={(event) => move(Number(event.target.value))}
      />
    </div>
    <div className="fmt-slide__ends" aria-hidden="true"><span>{withUnit(first.value, question.unit)}</span><span>{withUnit(lastTick.value, question.unit)}</span></div>
    <button type="button" className="fmt-lock" data-action="submit-slide" disabled={disabled} onClick={() => {
      rememberSlide(question.questionInstanceId, tick.value);
      onChoose(tick.token);
    }}>
      <Check size={20} aria-hidden="true" /> Lock in {label}
    </button>
  </div>;
};

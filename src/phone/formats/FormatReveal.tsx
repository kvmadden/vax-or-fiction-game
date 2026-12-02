// Each interactive format's own reveal moment: the right answer animates in where the player just answered. A swipe
// stamps FACT or FICTION, a sort drops every chip into its right bucket, a match draws each pair in its color, and a
// slide carries the true value along the track from the player's guess. Reduced motion shows the end state at once.
import React, { useEffect, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { Check, X } from 'lucide-react';
import type { PublicQuestion, PublicReveal } from '../../network/protocol';
import { keepCompounds } from '../keep-compounds';
import { duePlacement, letterIndex, matchPairs, recallSlide, slidePosition, sortPlacement, withUnit } from './format-logic';

interface RevealProps {
  question: PublicQuestion;
  reveal: PublicReveal;
  /** The player's own token, or null when they did not answer. */
  choice: string | null;
}

const Mark: React.FC<{ right: boolean }> = ({ right }) => (right
  ? <Check className="fmt-mark fmt-mark--right" size={16} strokeWidth={3} aria-label="right" />
  : <X className="fmt-mark fmt-mark--wrong" size={16} strokeWidth={3} aria-label="moved" />);

const SwipeReveal: React.FC<RevealProps> = ({ reveal }) => {
  const fact = reveal.answerToken !== 'false';
  return <div className="fmt-reveal fmt-reveal--swipe" data-role="format-reveal" data-format="swipe">
    <span className="fmt-stamp" data-tone={fact ? 'fact' : 'fiction'}>{fact ? 'Fact' : 'Fiction'}</span>
  </div>;
};

const SortReveal: React.FC<RevealProps> = ({ question, reveal, choice }) => {
  const config = question.sort!;
  const truth = sortPlacement(reveal.answerToken, config.items.length) ?? [];
  const mine = sortPlacement(choice, config.items.length);
  return <div className="fmt-reveal fmt-reveal--sort" data-role="format-reveal" data-format="sort">
    {([0, 1] as const).map((bucket) => <div key={bucket} className="fmt-bucket fmt-bucket--reveal" data-bucket={bucket}>
      <p className="fmt-bucket__label">{config.buckets[bucket]}</p>
      <ul className="fmt-bucket__items">
        {config.items.map((text, index) => ({ text, index })).filter(({ index }) => truth[index] === bucket).map(({ text, index }, order) => {
          const right = mine ? mine[index] === bucket : false;
          return <li key={index} className="fmt-chip fmt-chip--reveal" data-right={right ? 'true' : 'false'} style={{ ['--fmt-delay' as string]: `${order * 90}ms` }}>
            <Mark right={right} /><span>{keepCompounds(text)}</span>
          </li>;
        })}
      </ul>
    </div>)}
  </div>;
};

const MatchReveal: React.FC<RevealProps> = ({ question, reveal, choice }) => {
  const { lefts, rights } = question.match!;
  const truth = matchPairs(reveal.answerToken, lefts.length) ?? lefts.map((_, index) => index);
  const mine = matchPairs(choice, lefts.length);
  return <ul className="fmt-reveal fmt-reveal--match" data-role="format-reveal" data-format="match">
    {lefts.map((left, index) => {
      const right = mine ? mine[index] === truth[index] : false;
      return <li key={index} className="fmt-pair" data-pair={truth[index]} data-right={right ? 'true' : 'false'} style={{ ['--fmt-delay' as string]: `${index * 110}ms` }}>
        <span className="fmt-pair__side">{keepCompounds(left)}</span>
        <span className="fmt-pair__link" aria-hidden="true" />
        <span className="fmt-pair__side fmt-pair__side--right">{keepCompounds(rights[truth[index]!]!)}</span>
        <Mark right={right} />
      </li>;
    })}
  </ul>;
};

const SlideReveal: React.FC<RevealProps> = ({ question, reveal }) => {
  const reduceMotion = useReducedMotion();
  const truth = Number(reveal.answerValue);
  const guess = recallSlide(question.questionInstanceId);
  const truthAt = slidePosition(question.options, truth);
  const guessAt = guess === null ? null : slidePosition(question.options, guess);
  const [shown, setShown] = useState(() => (reduceMotion || !Number.isFinite(truth) ? truth : (guess ?? truth)));
  const [arrived, setArrived] = useState(Boolean(reduceMotion));
  const [moving, setMoving] = useState(false);
  useEffect(() => {
    if (reduceMotion || !Number.isFinite(truth)) return undefined;
    const from = guess ?? truth;
    const begin = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - begin) / 900);
      const eased = 1 - (1 - t) ** 3;
      const value = from + (truth - from) * eased;
      setShown(Number.isInteger(truth) ? Math.round(value) : Math.round(value * 10) / 10);
      if (t < 1) frame = requestAnimationFrame(step);
      else setArrived(true);
    };
    // A beat on the guess first, so the eye finds it before the truth sets off.
    const delay = window.setTimeout(() => { setMoving(true); frame = requestAnimationFrame(step); }, 250);
    return () => { window.clearTimeout(delay); cancelAnimationFrame(frame); };
  }, [guess, reduceMotion, truth]);
  const travelAt = reduceMotion || arrived || moving ? truthAt : (guessAt ?? truthAt);
  return <div className="fmt-reveal fmt-reveal--slide" data-role="format-reveal" data-format="slide" data-arrived={arrived ? 'true' : 'false'}>
    <p className="fmt-slide__value fmt-slide__value--truth"><span className="fmt-slide__number" data-role="slide-truth">{withUnit(shown, question.unit)}</span></p>
    <div className="fmt-slide__track" aria-hidden="true">
      <span className="fmt-slide__fill" style={{ width: `${travelAt * 100}%` }} />
      {guessAt !== null ? <span className="fmt-slide__pin fmt-slide__pin--guess" style={{ left: `${guessAt * 100}%` }}><span>You: {withUnit(guess!, question.unit)}</span></span> : null}
      <span className="fmt-slide__pin fmt-slide__pin--truth" data-moving={moving && !arrived ? 'true' : undefined} style={{ left: `${travelAt * 100}%` }} />
    </div>
  </div>;
};

/** Myth meter: the slide's travel to the real survey number, with the survey named under it. */
const MeterReveal: React.FC<RevealProps> = (props) => {
  const source = props.reveal.citations[0]?.label;
  return <div className="fmt-meter" data-role="format-reveal" data-format="meter">
    <SlideReveal {...props} />
    {source ? <p className="fmt-meter__source" data-role="meter-source">{source}</p> : null}
  </div>;
};

/** Spot the mistake: the wrong line struck through, the line as it should have been said, and the player's own pick. */
const SpotReveal: React.FC<RevealProps> = ({ question, reveal, choice }) => {
  const lines = question.spot!.lines;
  const wrong = letterIndex(reveal.answerToken);
  const mine = letterIndex(choice);
  const right = mine !== null && mine === wrong;
  return <div className="fmt-reveal fmt-reveal--spot" data-role="format-reveal" data-format="spot">
    {wrong !== null ? <p className="fmt-fix fmt-fix--wrong"><span className="fmt-fix__tag">Said</span><s>{keepCompounds(lines[wrong]?.text ?? '')}</s>{mine === wrong ? <Mark right /> : null}</p> : null}
    {reveal.formatNotes?.correction ? <p className="fmt-fix fmt-fix--right"><span className="fmt-fix__tag">Better</span><span>{keepCompounds(reveal.formatNotes.correction)}</span></p> : null}
    {!right && mine !== null && lines[mine] ? <p className="fmt-fix fmt-fix--mine"><span className="fmt-fix__tag">You</span><span>{keepCompounds(lines[mine]!.text)}</span><Mark right={false} /></p> : null}
  </div>;
};

/** Who's due: every card marked due or not due, with its one-line reason and whether the player called it. */
const DueReveal: React.FC<RevealProps> = ({ question, reveal, choice }) => {
  const { patients } = question.due!;
  const truth = duePlacement(reveal.answerToken, patients.length) ?? [];
  const mine = duePlacement(choice, patients.length);
  const reasons = reveal.formatNotes?.notes ?? [];
  return <ul className="fmt-reveal fmt-reveal--due" data-role="format-reveal" data-format="due">
    {patients.map((patient, index) => {
      const right = mine ? mine[index] === truth[index] : false;
      return <li key={index} className="fmt-verdict" data-due={truth[index] ? 'true' : 'false'} data-right={right ? 'true' : 'false'} style={{ ['--fmt-delay' as string]: `${index * 110}ms` }}>
        <span className="fmt-verdict__head">
          <span className="fmt-verdict__name">{patient.name}</span>
          <span className="fmt-verdict__chip">{truth[index] ? 'Due' : 'Not due'}</span>
          <Mark right={right} />
        </span>
        {reasons[index] ? <span className="fmt-verdict__reason">{keepCompounds(reasons[index]!)}</span> : null}
      </li>;
    })}
  </ul>;
};

/** Build the answer: each reply tagged best or flat, with why, and the player's pick marked. */
const CraftReveal: React.FC<RevealProps> = ({ question, reveal, choice }) => {
  const notes = reveal.formatNotes?.notes ?? [];
  return <ul className="fmt-reveal fmt-reveal--craft" data-role="format-reveal" data-format="craft">
    {question.options.map((option, index) => {
      const best = option.token === reveal.answerToken;
      const mine = option.token === choice;
      return <li key={option.token} className="fmt-verdict" data-best={best ? 'true' : 'false'} data-mine={mine ? 'true' : undefined} style={{ ['--fmt-delay' as string]: `${index * 110}ms` }}>
        <span className="fmt-verdict__head">
          <span className="fmt-verdict__name">{option.label}</span>
          <span className="fmt-verdict__chip">{best ? 'Works' : 'Falls flat'}</span>
          {mine ? <span className="fmt-verdict__you">You</span> : null}
        </span>
        {best ? <span className="fmt-verdict__quote">{keepCompounds(option.text)}</span> : null}
        {notes[index] ? <span className="fmt-verdict__reason">{keepCompounds(notes[index]!)}</span> : null}
      </li>;
    })}
  </ul>;
};

export const FormatReveal: React.FC<RevealProps> = (props) => {
  const { question } = props;
  if (question.format === 'swipe') return <SwipeReveal {...props} />;
  if (question.format === 'slide') return <SlideReveal {...props} />;
  if (question.format === 'meter') return <MeterReveal {...props} />;
  if (question.kind === 'spot' && question.spot) return <SpotReveal {...props} />;
  if (question.kind === 'due' && question.due) return <DueReveal {...props} />;
  if (question.kind === 'craft' && question.craft) return <CraftReveal {...props} />;
  if (question.kind === 'sort' && question.sort) return <SortReveal {...props} />;
  if (question.kind === 'match' && question.match) return <MatchReveal {...props} />;
  return null;
};

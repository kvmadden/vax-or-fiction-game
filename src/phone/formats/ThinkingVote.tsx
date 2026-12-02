// Solo's thinking formats (Kevin, 2026-11-12: each one asks the player to think, not just recall). Spot the mistake reads
// a short counter conversation and taps the one wrong pharmacist line. Who's due taps every patient card due for a
// vaccine today, from none to all. Build the answer picks the best of three replies to a hesitant patient. Each turns a
// tap into the choice token its kind scores, then hands it to PhoneVote's own submit path, so the reveal, the points
// and the right and wrong sounds are the ones every other question uses. Every target is at least 44px.
import React, { useState } from 'react';
import { Check, MessageCircle } from 'lucide-react';
import type { PublicQuestion } from '../../network/protocol';
import { keepCompounds } from '../keep-compounds';
import { cuePhoneChrome } from '../phone-vote-utils';
import { dueChoice, lockLabel } from './format-logic';

interface FormatProps {
  question: PublicQuestion;
  disabled: boolean;
  onChoose: (token: string) => void;
}

const letter = (index: number) => String.fromCharCode(97 + index);

/** Spot the mistake: the conversation in bubbles. Only the pharmacist's lines are buttons. */
export const SpotVote: React.FC<FormatProps> = ({ question, disabled, onChoose }) => {
  const lines = question.spot!.lines;
  const [picked, setPicked] = useState<number | null>(null);
  const pick = (index: number) => {
    if (disabled) return;
    cuePhoneChrome();
    setPicked((current) => (current === index ? null : index));
  };
  return <div className="fmt-spot" data-role="spot-format">
    <ol className="fmt-spot__chat" aria-label="The conversation">
      {lines.map((line, index) => (line.who === 'pharmacist'
        ? <li key={index} className="fmt-spot__row fmt-spot__row--rx">
          <button type="button" className="fmt-bubble fmt-bubble--rx" data-role="spot-line" data-index={index}
            data-picked={picked === index ? 'true' : undefined} aria-pressed={picked === index} disabled={disabled}
            aria-label={`Pharmacist: ${line.text}`} onClick={() => pick(index)}>
            {keepCompounds(line.text)}
          </button>
        </li>
        : <li key={index} className="fmt-spot__row fmt-spot__row--patient">
          <p className="fmt-bubble fmt-bubble--patient"><span className="sr-only">Patient: </span>{keepCompounds(line.text)}</p>
        </li>))}
    </ol>
    <button type="button" className="fmt-lock" data-action="submit-spot" disabled={disabled || picked === null}
      onClick={() => picked !== null && onChoose(letter(picked))}>
      {picked === null ? 'Tap the wrong line' : 'Lock it in'}
    </button>
  </div>;
};

/** Who's due: tap each patient card due today. Locking in with none tapped says nobody is due. */
export const DueVote: React.FC<FormatProps> = ({ question, disabled, onChoose }) => {
  const { patients } = question.due!;
  const [due, setDue] = useState<boolean[]>(() => patients.map(() => false));
  const toggle = (index: number) => {
    if (disabled) return;
    cuePhoneChrome();
    setDue((current) => current.map((value, at) => (at === index ? !value : value)));
  };
  const count = due.filter(Boolean).length;
  return <div className="fmt-due" data-role="due-format" data-count={patients.length}>
    <ul className="fmt-due__cards">
      {patients.map((patient, index) => <li key={index}>
        <button type="button" className="fmt-card" data-role="due-card" data-index={index}
          data-due={due[index] ? 'true' : undefined} aria-pressed={due[index]} disabled={disabled}
          aria-label={`${patient.name}. ${patient.detail}. ${due[index] ? 'Marked due' : 'Not marked'}`}
          onClick={() => toggle(index)}>
          <span className="fmt-card__head">
            <span className="fmt-card__name">{patient.name}</span>
            <span className="fmt-card__tick" aria-hidden="true">{due[index] ? <><Check size={14} strokeWidth={3} /> Due</> : 'Tap if due'}</span>
          </span>
          <span className="fmt-card__detail">{keepCompounds(patient.detail)}</span>
        </button>
      </li>)}
    </ul>
    <button type="button" className="fmt-lock" data-action="submit-due" disabled={disabled} onClick={() => onChoose(dueChoice(due))}>
      {lockLabel(count, patients.length)}
    </button>
  </div>;
};

/** Build the answer: the patient's line, then three replies. Tap one, then lock it in. */
export const CraftVote: React.FC<FormatProps> = ({ question, disabled, onChoose }) => {
  const [picked, setPicked] = useState<string | null>(null);
  return <div className="fmt-craft" data-role="craft-format">
    <p className="fmt-bubble fmt-bubble--patient fmt-craft__line"><MessageCircle size={16} aria-hidden="true" /><span><span className="sr-only">The patient says: </span>{keepCompounds(question.craft!.patientLine)}</span></p>
    <div className="fmt-craft__replies" role="group" aria-label="Your reply">
      {question.options.map((option) => <button key={option.token} type="button" className="fmt-reply" data-role="craft-reply"
        data-choice={option.token} data-picked={picked === option.token ? 'true' : undefined} aria-pressed={picked === option.token}
        disabled={disabled} onClick={() => { if (disabled) return; cuePhoneChrome(); setPicked(option.token); }}>
        <span className="fmt-reply__letter" aria-hidden="true">{option.label}</span>
        <span>{keepCompounds(option.text)}</span>
      </button>)}
    </div>
    <button type="button" className="fmt-lock" data-action="submit-craft" disabled={disabled || !picked} onClick={() => picked && onChoose(picked)}>
      {picked ? 'Say this one' : 'Pick a reply'}
    </button>
  </div>;
};

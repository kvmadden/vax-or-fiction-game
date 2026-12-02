import React, { useEffect, useId, useRef, useState } from 'react';
import { ArrowUpRight, MessageSquareQuote, X } from 'lucide-react';
import { EmphasizedText } from '../components/EmphasizedText';
import { StageCones } from '../components/show/StageCones';
import { COUNTER_SOURCE, type CounterReply } from './counter-replies.generated';
import { debriefHeadline, type DebriefItem, type DebriefModel } from './debrief-model';

/**
 * The facilitator debrief (frontline readiness, 2026-11-13). One idea: the claims this team got most wrong, each with
 * how the room split, the answer, its source and one approved line to say at the counter. One action per card:
 * Practice the reply, which opens the matching Counter intelligence branch. Styles live in debrief.css, imported by
 * the two surfaces that mount this (the live overlay and the /debrief sample page), so a unit test can render it.
 */

export interface DebriefViewProps {
  model: DebriefModel;
  /** Live room only: returns to the recap. */
  onClose?: () => void;
  /** The sample page's brand mark and quiet way back into the game. */
  header?: React.ReactNode;
  footer?: React.ReactNode;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function SplitBar({ item }: { item: DebriefItem }) {
  const total = Math.max(1, item.split.reduce((sum, segment) => sum + segment.count, 0));
  const binary = item.kind === 'binary';
  const describe = (segment: DebriefItem['split'][number]) => (binary ? `${segment.count} said ${segment.label}` : `${segment.count} ${segment.label.toLowerCase()}`);
  const label = item.split.map((segment) => `${describe(segment)}${binary && segment.right ? ', the right answer' : ''}`).join('. ');
  return (
    <div className="debrief-split" data-role="debrief-split">
      <p className="debrief-split-figure">
        <strong>{item.pctRight}%</strong>
        <span>of your team got it right</span>
      </p>
      <div className="debrief-bar" role="img" aria-label={label}>
        {item.split.filter((segment) => segment.count > 0).map((segment) => (
          <span
            key={segment.label}
            className="debrief-bar-segment"
            data-right={segment.right ? 'true' : 'false'}
            style={{ flexGrow: segment.count / total }}
          />
        ))}
      </div>
      <ul className="debrief-legend" aria-hidden="true">
        {item.split.map((segment) => (
          <li key={segment.label} data-right={segment.right ? 'true' : 'false'}>
            <span className="debrief-legend-dot" />
            {describe(segment)}
            {binary && segment.right ? <em>right</em> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

function DebriefCard({ item, onPractice }: { item: DebriefItem; onPractice: (reply: CounterReply, trigger: HTMLButtonElement) => void }) {
  const source = item.sources[0];
  return (
    <li className="debrief-card" data-role="debrief-card" data-question-id={item.questionId} data-has-reply={item.reply ? 'true' : 'false'}>
      <div className="debrief-card-main">
        <p className="debrief-claim">
          <span className="debrief-rank" aria-label={`Number ${item.rank}`}>{item.rank}</span>
          <span className="debrief-claim-text"><EmphasizedText text={item.claim} phrases={item.claimEmphasis} tone="heading" /></span>
        </p>
        <SplitBar item={item} />
        <div className="debrief-answer" data-role="debrief-answer">
          <span className="debrief-chip" data-tone={item.answerTone}>{item.answerChip}</span>
          <p>{item.answerText}</p>
        </div>
        {source ? (
          <p className="debrief-source" data-role="debrief-source">
            <span className="debrief-source-label">Source</span>{' '}
            {source.url
              ? <a href={source.url} target="_blank" rel="noopener noreferrer">{source.label}</a>
              : <cite>{source.label}</cite>}
          </p>
        ) : null}
        {item.reply ? null : (
          <p className="debrief-practice-none">No approved counter line for this claim yet. Talk it through with the source.</p>
        )}
      </div>
      {item.reply ? (
        <aside className="debrief-practice" aria-label="Practice at the counter">
          <span className="debrief-practice-kicker">Say it at the counter</span>
          <blockquote className="debrief-practice-line">{`“${item.reply.staffLine}”`}</blockquote>
          <button
            type="button"
            className="debrief-practice-button"
            data-role="debrief-practice"
            onClick={(event) => onPractice(item.reply!, event.currentTarget)}
          >
            <MessageSquareQuote size={20} aria-hidden="true" />
            Practice the reply
          </button>
        </aside>
      ) : null}
    </li>
  );
}

function PracticeSheet({ reply, onClose }: { reply: CounterReply; onClose: () => void }) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
    // Hold the page (and the live overlay) still behind the sheet, so a phone scroll moves only the sheet.
    const scrollers = [document.documentElement, ...Array.from(document.querySelectorAll<HTMLElement>('.debrief-overlay'))];
    const previous = scrollers.map((element) => element.style.overflow);
    scrollers.forEach((element) => { element.style.overflow = 'hidden'; });
    return () => scrollers.forEach((element, index) => { element.style.overflow = previous[index] ?? ''; });
  }, []);
  const name = reply.patientName;
  return (
    <div
      className="debrief-sheet-backdrop"
      data-role="debrief-practice-sheet"
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div className="debrief-sheet" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="debrief-sheet-head">
          <div>
            <span className="debrief-kicker">Practice the reply</span>
            <h2 id={titleId}>{`${name} at the counter`}</h2>
            <p className="debrief-sheet-from">{`From ${name}'s file in Counter intelligence, where every fact a player can say cites its public-health source.`}</p>
          </div>
          <button ref={closeRef} type="button" className="debrief-icon-button" onClick={onClose} aria-label="Close practice">
            <X size={20} aria-hidden="true" />
          </button>
        </header>
        <ol className="debrief-convo" aria-label={`The exchange from ${name}'s file`}>
          <li data-who="patient"><span>{name}</span><p>{reply.patientLine}</p></li>
          <li data-who="you"><span>You</span><p>{reply.staffLine}</p></li>
          <li data-who="patient"><span>{name}</span><p>{reply.patientReply}</p></li>
        </ol>
        <div className="debrief-backed">
          <span className="debrief-backed-label">Why it holds up</span>
          {reply.claims.map((claim) => (
            <p key={claim.id}>
              {claim.text}{' '}
              <a href={claim.url} target="_blank" rel="noopener noreferrer">{`${claim.org} · ${claim.title}`}</a>
            </p>
          ))}
        </div>
        <a className="debrief-play" href={COUNTER_SOURCE.playUrl} target="_blank" rel="noopener noreferrer" data-role="debrief-play">
          {`Play ${name}'s conversation`}
          <ArrowUpRight size={20} aria-hidden="true" />
        </a>
        <p className="debrief-sheet-note">
          {`Opens Counter intelligence in a new tab. Pick ${name}'s file to try other replies and see how ${name} takes them. `}
          <a href={COUNTER_SOURCE.caseUrl} target="_blank" rel="noopener noreferrer">How it was built</a>
        </p>
      </div>
    </div>
  );
}

/** Every claim the room answered, as a column of its share right. The debriefed misses carry their number. */
function Glance({ model }: { model: DebriefModel }) {
  if (model.glance.length < 2) return null;
  const label = `All ${model.glance.length} claims by share right. ${model.items.map((item) => `Number ${item.rank}: ${item.pctRight}%`).join('. ')}`;
  return (
    <figure className="debrief-glance" data-role="debrief-glance">
      <div className="debrief-glance-chart" role="img" aria-label={label}>
        {model.glance.map((entry) => (
          <span key={entry.questionId} className="debrief-glance-col" data-missed={entry.rank ? 'true' : 'false'}>
            <span className="debrief-glance-bar" style={{ height: `${Math.max(4, entry.pctRight)}%` }} />
            <span className="debrief-glance-rank" aria-hidden="true">{entry.rank ?? ''}</span>
          </span>
        ))}
      </div>
      <figcaption>{`All ${model.glance.length} claims in play order. Taller means more got it right.`}</figcaption>
    </figure>
  );
}

export const DebriefView: React.FC<DebriefViewProps> = ({ model, onClose, header, footer }) => {
  const [practice, setPractice] = useState<CounterReply | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const openPractice = (reply: CounterReply, trigger: HTMLButtonElement) => {
    triggerRef.current = trigger;
    setPractice(reply);
  };
  const closePractice = () => {
    setPractice(null);
    triggerRef.current?.focus();
  };
  useEffect(() => {
    if (!practice && !onClose) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (practice) closePractice();
      else onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const count = model.items.length;
  return (
    <div className="debrief" data-screen="debrief" data-sample={model.sample ? 'true' : 'false'}>
      <StageCones calm />
      <header className="debrief-top">
        {header}
        <div className="debrief-pills">
          <span className="debrief-kicker">Team debrief</span>
          {model.sample ? <span className="debrief-sample-pill" data-role="debrief-sample-label">Sample room, not real data</span> : null}
        </div>
        {onClose ? (
          <button type="button" className="debrief-back" onClick={onClose} data-role="debrief-close">Back to the recap</button>
        ) : null}
      </header>
      <main className="debrief-main">
        <section className="debrief-hero">
          <div className="debrief-hero-copy">
            <h1>{debriefHeadline(count)}</h1>
            <p className="debrief-meta">
              {model.pctRightOverall === null
                ? 'No phone answers were locked in this room.'
                : `${plural(model.questionsPlayed, 'claim', 'claims')} answered · ${plural(model.answers, 'answer', 'answers')} · ${model.pctRightOverall}%\u00a0right\u00a0overall`}
            </p>
          </div>
          <Glance model={model} />
        </section>
        {count > 0 ? (
          <ol className="debrief-list">
            {model.items.map((item) => <DebriefCard key={item.questionId} item={item} onPractice={openPractice} />)}
          </ol>
        ) : null}
        <p className="debrief-privacy">Counts only. The debrief never shows who answered what.</p>
      </main>
      {footer}
      {practice ? <PracticeSheet reply={practice} onClose={closePractice} /> : null}
    </div>
  );
};

export default DebriefView;

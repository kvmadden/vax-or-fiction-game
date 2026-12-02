import React from 'react';
import { Check, X } from 'lucide-react';

/** One mark for each real question in the round, including unanswered ones. */
export const SoloRunDots: React.FC<{ outcomes: readonly (boolean | null)[] }> = ({ outcomes }) => {
  if (outcomes.length === 0) return null;
  const answered = outcomes.filter((outcome) => outcome !== null).length;
  const right = outcomes.filter((outcome) => outcome === true).length;
  return <div className="solo-run-dots" data-role="solo-run-dots" style={{ '--solo-dots-count': outcomes.length } as React.CSSProperties}
    role="img" aria-label={`Round progress: ${answered} of ${outcomes.length} answered, ${right} right`}>
    {outcomes.map((outcome, index) => <span key={index} className="solo-run-dots__mark"
      data-outcome={outcome === null ? 'upcoming' : outcome ? 'right' : 'missed'} aria-hidden="true">
      {outcome === null ? null : outcome ? <Check /> : <X />}
    </span>)}
  </div>;
};

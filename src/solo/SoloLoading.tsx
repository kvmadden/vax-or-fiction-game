import { useEffect, useState } from 'react';
import './solo-loading.css';

// This component stays in the entry chunk so there is something to see while the larger
// solo game loads. The placeholders never act like buttons or announce fake topics.
export function SoloLoading() {
  const [showStatus, setShowStatus] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setShowStatus(true), 1000);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <main className="solo-loading" aria-busy="true" aria-label="Loading solo topics">
      <div className="solo-loading__column">
        <div className="solo-loading__skeleton" aria-hidden="true">
          <div className="solo-loading__shape solo-loading__brand" />
          <div className="solo-loading__intro">
            <div className="solo-loading__shape solo-loading__kicker" />
            <div className="solo-loading__shape solo-loading__title" />
            <div className="solo-loading__shape solo-loading__scoring" />
          </div>
        </div>
        <p className="solo-loading__status" role="status" aria-live="polite">{showStatus ? 'Loading topics' : ''}</p>
        <div className="solo-loading__rows" aria-hidden="true">
          <div className="solo-loading__shape solo-loading__row" />
          <div className="solo-loading__shape solo-loading__row" />
          <div className="solo-loading__shape solo-loading__row" />
          <div className="solo-loading__shape solo-loading__row" />
          <div className="solo-loading__shape solo-loading__row" />
        </div>
      </div>
    </main>
  );
}

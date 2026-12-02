import React, { useMemo } from 'react';
import { vaxOrFictionDeck } from '../data/decks/vax-or-fiction';
import { SiteBrand } from '../screens/site/SiteBrand';
import { buildDebrief } from './debrief-model';
import { DebriefView } from './DebriefView';
import { buildRoomResults } from './room-results';
import { SAMPLE_ROOM, sampleRun } from './sample-room';
import '../screens/site/site-page.css';
import './debrief.css';

/**
 * /debrief: the facilitator debrief over the SAMPLE room (sample-room.ts), so anyone can see what a host gets at the
 * end of a room without hosting one. The votes are synthetic and the page says so first. Everything else is shipped
 * content: the Teams demo questions, their sources and the approved Counter intelligence replies.
 */
export const DebriefPage: React.FC = () => {
  const model = useMemo(() => {
    const run = sampleRun(vaxOrFictionDeck);
    const results = buildRoomResults(SAMPLE_ROOM.deckId, run, SAMPLE_ROOM.tallies);
    return buildDebrief({ deckId: SAMPLE_ROOM.deckId, deck: vaxOrFictionDeck, run, results, sample: true });
  }, []);
  return (
    <DebriefView
      model={model}
      header={<a className="debrief-brand" href="/" aria-label="Vax or Fiction? Home"><SiteBrand /></a>}
      footer={(
        <footer className="debrief-footer">
          <span>{`${SAMPLE_ROOM.phones} phones and their votes are made up for this sample. A hosted room shows its own counts here when the game ends.`}</span>
          <a href="/">Host a room</a>
        </footer>
      )}
    />
  );
};

export default DebriefPage;

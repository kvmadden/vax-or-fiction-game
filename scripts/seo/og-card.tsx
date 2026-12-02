// The link-preview card (public/og-image.jpg), drawn from the landing page's own parts: the full-strength stage cones
// and lights, the full wordmark with its syringe, and the walk-in hook line set the way the old landing kicker set it,
// beside one real myth from the deck posed as a fact or fiction card. scripts/seo/render-og-image.mjs screenshots it
// at 1200 by 630. Development only, never bundled.
import { createRoot } from 'react-dom/client';
import '../../src/index.css';
import '../../src/styles/presentation.css';
import '../../src/styles/opening-stage.css';
import '../../src/styles/preshow-stage.css';
import '../../src/styles/show-atmosphere.css';
import '../../src/styles/game-night.css';
import './og-card.css';
import { ShowWordmark } from '../../src/components/show/ShowWordmark';
import { StageCones } from '../../src/components/show/StageCones';
import { WALKIN_JOIN_LINE } from '../../src/data/walkin-lyrics';
import { OG_CLAIM } from './og-claim';

function OgCard() {
  return (
    <main className="entry-screen entry-screen-hero og-card" data-og-card>
      <div className="entry-stage" aria-hidden="true">
        <StageCones />
        <div className="show-lights" />
        <div className="og-card__beams" />
      </div>
      <section className="og-card__brand">
        <h1 className="entry-hero-art og-card__mark" aria-label="Vax or Fiction?">
          <ShowWordmark />
          <span className="og-card__glint" aria-hidden="true" />
        </h1>
        <p className="entry-kicker og-card__hook">{WALKIN_JOIN_LINE}</p>
      </section>
      <aside className="og-card__claim" aria-label="A sample claim">
        <p className="og-card__eyebrow">{OG_CLAIM.topic} · Fact or fiction?</p>
        <p className="og-card__statement">{OG_CLAIM.statement}</p>
        <div className="og-card__answers">
          <span className="og-card__answer og-card__answer--fact">FACT</span>
          <span className="og-card__answer og-card__answer--fiction">FICTION</span>
        </div>
      </aside>
      <div className="og-card__finish" aria-hidden="true" />
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<OgCard />);

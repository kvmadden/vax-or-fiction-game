// The claim the link-preview card poses: a real myth from the game's own deck, read from the deck rather than copied,
// so the card can never show wording the game does not. It is the myth of the Flu topic's "which is the myth" question
// (vax-or-fiction q25, mythIndex 0), so its true answer is known: fiction. The card poses it and never answers it.
import { vaxOrFictionDeck } from '../../src/data/decks/vax-or-fiction';
import { SOLO_THEMES } from '../../src/data/decks/topics/themes';

const DECK_ID = 'vax-or-fiction';
const CLAIM_ID = 'q25';
const question = vaxOrFictionDeck.questions.find((item) => item.id === CLAIM_ID) as
  | { kind: string; statements?: string[]; mythIndex?: number }
  | undefined;
if (!question || question.kind !== 'myth-among-three' || !question.statements || question.mythIndex === undefined) {
  throw new Error(`the ${DECK_ID} deck has no myth-among-three ${CLAIM_ID} for the og card`);
}
const theme = SOLO_THEMES.find((item) => item.picks.some(([deck, id]) => deck === DECK_ID && id === CLAIM_ID));
if (!theme) throw new Error(`${DECK_ID} ${CLAIM_ID} sits in no solo topic`);

export const OG_CLAIM = { statement: question.statements[question.mythIndex]!, topic: theme.label, answer: 'fiction' } as const;

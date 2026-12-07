# Vax or Fiction

Vax or Fiction is an immunization quiz game for educators, groups, and solo players.

[Play a sample question](https://kvmadden.com/projects/vax-or-fiction-game/#try).

**Run locally.** Run `npm install` and `npm run dev`, then open the address Vite prints and choose **Host a game**, **Join a game**, or **Play on your own**.

One screen hosts the show, the room calls true or false (or picks the
better reply, the myth, the number or the order) on their phones, and every reveal shows the public source behind the
answer. There is also a solo mode for one player.

This is an educational game, not medical advice. Questions cite public sources (mostly CDC, plus FDA, WHO and NLM
pages). They have not had clinical review.

## Problem

Vaccine guidance changes often: age cutoffs move, products change, old contraindications go away. The people who
answer patients' vaccine questions, and the people who teach them, need to practice the current rules and the
wording of a good reply, not just read them once. A slide deck does not check what the room actually believes, and a
quiz app does not start a conversation. This game puts a claim on a shared screen, collects everyone's call before
the reveal, then shows the evidence and a one-line takeaway. The question bank is built so that a topic can be
replayed without repeating itself and so that difficulty is deliberate, not accidental.

## How it works

```mermaid
flowchart LR
  subgraph Host browser
    Store[Game store<br/>phase, votes, scores] --> Proj[Projection<br/>public state + per-phone state]
  end
  Proj -->|room state, no answer key while voting| Relay
  Relay -->|votes, reactions| Store
  Relay{{Relay<br/>local WebSocket by default<br/>or optional Supabase RPC}}
  Relay <--> P1[Phone]
  Relay <--> P2[Phone]
  subgraph Build time
    Meta[content/bank/metadata/*.json<br/>concepts, ratings, sources] --> BB[scripts/build-bank.mjs] --> Slice[metadata.generated.ts]
  end
  Slice --> Dealer[Solo dealer]
  Decks[src/data/decks<br/>question text + citations] --> Store
  Decks --> Dealer
```

- **One authoritative host.** The host's store owns the game. Phones get a projection: the public room state (no
  answer key while voting is open, and opaque re-shuffled tokens for order questions, since the order is the answer)
  plus their own vote, result and rank. Every message is validated against an exact key list on both ends.
- **Relays.** `npm run dev` attaches a local WebSocket relay to the Vite server, so a host tab and phone tabs play a
  real room with no other setup. An optional Supabase backend (`supabase/migrations/`) runs the same protocol through
  one security-definer Postgres function called with the publishable key, with per-network room budgets. Solo mode
  needs neither.
- **Question bank.** Player-facing text and citations live in 13 deck modules. Everything about a question lives
  beside it in a metadata sidecar: its concept, rotation role, difficulty and the ratings behind it, skill, audience,
  tags, and a review-by date set from how quickly its kind of guidance changes. Details in
  [docs/QUESTION-BANK.md](docs/QUESTION-BANK.md), architecture in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

### The question bank

- **Concepts.** 144 distinct questions map to 119 concepts in `content/bank/concepts.json`. Two questions that test
  the same idea share a concept, so a round never deals both.
- **Rotation.** 85 questions are `core` and 59 are `alternate`. A solo round plays a topic's whole rotation: every
  core question plus each alternate whose concept is not already covered. On a second play each core question with a
  same-kind twin swaps it in, so the length and kind mix stay the same and the content changes.
- **Difficulty rubric.** Four levels (easy, medium, hard, expert) defined against a mixed room, with an accuracy band
  per question kind that corrects for guessing (a true or false question is right half the time by chance). The
  rubric separates three calls: the level, wording flags (jargon, a buried hinge, a giveaway), and defects (a wrong
  or stale key). See [docs/QUESTION-DIFFICULTY-RUBRIC.md](docs/QUESTION-DIFFICULTY-RUBRIC.md).
- **Dealing.** The solo dealer orders a round with the fewest same-kind neighbors the counts allow, and fills the
  first, middle and last thirds with easier to harder levels where the pool supports it.
- **Sources.** All 174 question appearances cite at least one source, 76 distinct URLs in total. The stage shows the
  source on the evidence card after each reveal.

The difficulty ratings in the metadata were made by AI model raters following the rubric, and each record names the
model and run. They estimate how hard a question is. They are not a check on whether it is correct.

## Evidence

All commands below were run on 2026-10-30 on macOS (Apple silicon), Node 24.14.1, Playwright 1.61.1 (Chromium and
WebKit).

| Command | Result |
| --- | --- |
| `npm test` (unit) | 1,333 tests, 1,333 pass |
| `npm run lint` (oxlint) | 0 errors, 25 warnings |
| `npm run build` (`tsc -b` and `vite build`) | passes |
| `npm run check` | 1,333 unit tests plus 312 integration and browser tests across 28 test steps, 8 standalone script checks, lint and build. See the note below. |
| `npm run check:db` | not run here: it needs a local PostgreSQL 17 |

`npm run check` covers the local relay with real WebSockets, the Supabase relay and archive clients against in-process
HTTP fixtures, the security suite, five checks on the built output (phone bundles carry no presenter cues, site pages
are separate chunks, static routing and the 404, no build manifest by default, no gmail address in any built JS asset), and
browser suites in Chromium and WebKit: phone layouts from 320 to 430 px wide, keyboard and clicker ownership, focus
handling, the HUD, and WCAG AA contrast for every word in every look.

Note on the full run: two browser tests are timing-sensitive under heavy machine load (one animation-sampling test in
`test:flavor`, and the first test in `test:topic-patterns`, which checks fade durations and that a pattern tile is
fetched once). Each failed in some full runs on a machine with a load average above 150 and passed on re-run: 3 of 3
times each in isolation, and the whole `test:topic-patterns` file 15 of 15 on its third full run. Every other step
passed. The run stops at its first failing step, so the steps after `test:flavor` were run on their own.

**Rater agreement, measured from the shipped metadata.** Method: for each of the 144 current records, compare the two
independent rater levels (`rater-a`, `rater-b`) on the four-level scale. Both raters were instances of the same model.

| Measure | Value |
| --- | --- |
| Exact agreement | 121 of 144 (84.0%) |
| Within one level | 144 of 144 |
| Linear-weighted Cohen's kappa | 0.81 (SE 0.04) |
| Quadratic-weighted Cohen's kappa | 0.88 (SE 0.03) |
| Records needing an adjudicator (split, or both raters unsure) | 47 |

Final levels are easy 67, medium 53, hard 19 and expert 5.

`src/irtPsychometrics.mjs` provides a pure zero-dependency psychometrics module for ordinal rater agreement and future item-level play calibration: 2-Parameter Logistic Item Response Theory (`2PL IRT`) item response $P(X=1 \mid \theta, a, b) = (1 + e^{-a(\theta - b)})^{-1}$ and Fisher information $I(\theta) = a^2 P(1 - P)$, safeguarded Newton-Raphson Maximum A Posteriori (`MAP`) learner ability $\hat{\theta}$ estimation under a $\mathcal{N}(0, 1)$ prior (converging finite and unique on all-correct and all-wrong streaks), Maximum Fisher Information adaptive item selection under concept-coverage constraints, and linear or quadratic-weighted Cohen's $\kappa_w$ with Fleiss-Cohen-Everitt standard errors.

## Design decisions and tradeoffs

- **Metadata as a sidecar, not inline.** Tuning a level never touches player-facing text, and a question shared by two
  decks carries one record. The cost is a join step and a coverage test that keeps the two in step.
- **The host is the only source of truth.** Phones render projections and send intents. It keeps scoring and answer
  keys off the wire, at the cost of the host tab having to stay open for the whole game.
- **Polling RPC instead of a realtime channel for the hosted relay.** One Postgres function owns validation,
  budgets and retention, so there is no second server to run. The tradeoff is latency and request volume compared with
  a socket.
- **Points follow the question kind, not its difficulty.** A rating change never changes anyone's score, so ratings
  can move without making old games incomparable.
- **Difficulty rated by AI raters against a written rubric, with an adjudicator.** It made rating the question bank
  practical and leaves a reason on every record. Two instances of one model are not independent judges, so play data
  should eventually replace these levels.

## Limits

- No clinical review. Sources are cited per question, but no clinician has checked the content, and guidance can
  change after a source's accessed date. Every record carries a review-by date, and a unit test fails once any of those dates has passed.
- Difficulty is not tuned from play. The rubric describes the rule, but the game records no per-question answer data.
- No host-side adaptive difficulty and no cross-topic adaptive solo round.
- Phone rooms need a relay. A static deploy with no relay configured serves solo play and the hands-up offline mode
  only.
- The hosted relay and admin archive need your own Supabase project. Set the admin user id placeholder in
  `supabase/migrations/20260927160000_vof_recap_privacy_lockdown.sql` before applying it.
- Music was generated with ElevenLabs and the look and pattern art with Gemini image generation. See
  [docs/art/README.md](docs/art/README.md) and the Credits page.

## Run locally

```sh
npm install
npm run dev          # prints a local address, open it
```

Open the root URL and choose Host, Join or Solo. Solo is also at `/play`. To join from a phone on the same Wi-Fi, set
`VITE_JOIN_BASE_URL` to your machine's LAN address (see `.env.example`) so the QR code points there.

```sh
npm test             # unit tests
npm run check        # full local gate, needs Playwright browsers: npx playwright install chromium webkit
npm run check:db     # Postgres suites, need PostgreSQL 17 (set POSTGRES_BIN)
npm run relay        # standalone local relay for a separate build (VITE_WS_URL)
```

Optional hosted relay: copy `.env.example` to `.env.local`, apply `supabase/migrations/` to your own project, and set
`VITE_PRODUCTION_RELAY=true`, `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Use the publishable key only.
Anything prefixed `VITE_` ships to the browser.

## Development history

Built September to October 2026 over 1,140 commits in a private repository. The full history includes personal notes and private configuration, so this repository is a cleaned public snapshot. The rater-agreement measurement and this documentation were added for this release in October 2026.

## Copyright

Copyright Kevin Madden. All rights reserved. Shared for viewing as portfolio work. No license is granted to use, copy or modify.

Player names in tests and fixtures are fictional. Question content summarizes the public sources each question cites.
IBM Plex fonts are under the SIL Open Font License (`public/assets/fonts/`).

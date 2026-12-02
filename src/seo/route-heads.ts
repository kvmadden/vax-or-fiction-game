/**
 * Route head data (SEO pass, 2026-11-12). The one list of what each public address says about itself in its HTML head:
 * its title, its description, and whether it belongs in the sitemap. The build (scripts/seo/vite-seo-plugin.ts) writes a
 * copy of the built index.html per route with this head in it, so a crawler or a link preview reads the right title on
 * /about without running any JavaScript. Pure data: nothing here touches the browser, so the build and the tests import
 * it directly.
 *
 * Wording follows the site's own pages (About, Disclaimer, Credits). Keep it that way: change a page, change its line here.
 */

export const SITE_ORIGIN = 'https://vaxorfiction.com';
export const SITE_NAME = 'Vax or Fiction?';
export const SITE_TAGLINE = 'Talk it through. Let the evidence surprise you.';
/** The person credited as the maker in structured data. The pages credit "Kevin Madden, PharmD". */
export const SITE_AUTHOR = 'Kevin Madden';


export interface RouteHead {
  /** The address, always with a leading slash and no trailing slash ("/" for home). */
  path: string;
  title: string;
  description: string;
  /** Listed in sitemap.xml and llms.txt, and open to indexing when the site is indexable. */
  public: boolean;
}

export const ROUTE_HEADS: readonly RouteHead[] = [
  {
    path: '/',
    title: 'Vax or Fiction? A vaccine myth or fact game',
    description:
      'A party game about vaccine myths and facts. Call each claim on your phone and see the evidence behind it, from the CDC, ACIP, the FDA and the WHO.',
    public: true,
  },
  {
    path: '/play',
    title: 'Play on your own · Vax or Fiction?',
    description:
      'A solo round of Vax or Fiction? Pick a topic, call each vaccine claim, and see the public-health evidence behind every answer. No account needed.',
    public: true,
  },
  {
    path: '/about',
    title: 'About · Vax or Fiction?',
    description:
      'A room game about vaccine myths and facts, played on a big screen with everyone\'s phones, where a confident, correct call beats a fast guess.',
    public: true,
  },
  {
    path: '/disclaimer',
    title: 'Disclaimer · Vax or Fiction?',
    description:
      'Vax or Fiction? is an educational game, not medical advice. For real guidance on vaccines or your own health, talk to your pharmacist or healthcare provider.',
    public: true,
  },
  {
    path: '/privacy',
    title: 'Privacy · Vax or Fiction?',
    description:
      'There is no account and no sign-up. What Vax or Fiction? keeps while a room is open, and what it does not collect from players.',
    public: true,
  },
  {
    path: '/terms',
    title: 'Terms of use · Vax or Fiction?',
    description:
      'Plain, modest terms for hosting or joining a game of Vax or Fiction?, including nicknames, conduct, and how the terms change.',
    public: true,
  },
  {
    path: '/credits',
    title: 'Credits and sources · Vax or Fiction?',
    description:
      'Every claim in Vax or Fiction? traces back to a public source. The full list of question sources, plus credits for music, type and icons.',
    public: true,
  },
  // App addresses a room or a host uses. They get their own head so a shared join link previews well, but they are
  // never indexed and never listed: their content is a live room, not a page.
  {
    path: '/join',
    title: 'Join a game · Vax or Fiction?',
    description: 'Join a Vax or Fiction? room on your phone with the four-character code on the big screen.',
    public: false,
  },
  {
    path: '/remote',
    title: 'Presenter remote · Vax or Fiction?',
    description: 'The host\'s phone remote for a Vax or Fiction? room.',
    public: false,
  },
  {
    path: '/admin',
    title: 'Admin · Vax or Fiction?',
    description: 'Vax or Fiction? admin.',
    public: false,
  },
  // The facilitator debrief over a sample room with made-up votes. Shareable, but not a page to index.
  {
    path: '/debrief',
    title: 'Team debrief, sample room · Vax or Fiction?',
    description: 'What a host sees when a room ends: the claims the team got most wrong, each source, and a line to practice at the counter. Sample votes, not real data.',
    public: false,
  },
];

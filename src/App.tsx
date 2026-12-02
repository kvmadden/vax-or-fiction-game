import { lazy, Suspense, type ComponentType, type LazyExoticComponent } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { earlyWarmSurface, warmEarlyMusic } from './engine/music-warm';
import { hasHostIntent, rememberHostTab, resolveAppRoute, withHostRoom } from './network/room';
import { Entry } from './screens/Entry';
import { configureJourney, installJourneyNavigation, navigateInJourney, useJourneyPath } from './engine/journey-nav';
import type { JourneyPage } from './engine/journey-music';
import { DeviceLookRoot } from './looks/DeviceLookRoot';
import { pauseEffectsWhenHidden } from './ui/pause-when-hidden';

// Styles
import './styles/presentation.css';
import './styles/phone-live.css';
import './styles/opening-stage.css';
import './styles/question-chrome.css';
import './styles/presenter-remote.css';
import './styles/closing-critique.css'; // closing composition (critique item 9); after presentation.css on purpose
import './styles/leaderboard.css';
import './styles/editorial-cards.css';
// Scoped stage modules extracted from presentation.css:
import './styles/preshow-stage.css';
import './styles/show-atmosphere.css';
import './styles/restart-run.css';
import './styles/keyboard-help.css';
import './styles/admin.css';
import './styles/lyric-scroll.css';
import './styles/site-pages.css';
// The premium room phone screens and the presenter's pad, after the phone and pad styles above so they sit over them.
import './styles/phone-room.css';
import './styles/remote-clicker.css';
import './styles/emphasis.css';
// Game night on every screen (VOF-88, VOF-89), before the stage owner so it never places anything.
import './styles/game-night.css';
// The question's text lift and true or false labels at the card's middle, in every look (2026-11-12). It sits before the
// stage owner, as every stylesheet must, and its :root-scoped rules outrank the stage's own by specificity.
import './styles/readability.css';
// Every CSS animation pauses while the page is hidden (2026-11-12).
import './styles/effects.css';
import './styles/question-stage.css';
// Show looks (VOF-93). The look picker's own styles are small and live in setup. The drawn looks' stylesheets load
// the first time a page wears one (looks/looks-styles.ts), so Today never downloads them.
import './looks/picker.css';
// The landing screen's look control and its sheet (2026-11-12).
import './looks/landing-look.css';
import { warmSoloRoute } from './solo/warm-solo';
import { SoloLoading } from './solo/SoloLoading';

const PresentationSuite = lazy(() => import('./presentation/PresentationSuite'));
const PhoneSuite = lazy(() => import('./phone/PhoneSuite'));
const RemoteSuite = lazy(() => import('./phone/RemoteSuite'));
// Solo play (VOF-44) carries answers for its topics, so it stays its own lazy chunk that /join never loads.
const SoloSuite = lazy(() => import('./solo/SoloSuite'));
const Admin = lazy(() => import('./screens/Admin'));
// Site pages (VOF-45): about, legal and credits. Each its own lazy chunk so the game bundle
// never grows for them; a visitor to any one of these never fetches the others.
const About = lazy(() => import('./screens/site/About'));
const Disclaimer = lazy(() => import('./screens/site/Disclaimer'));
const Privacy = lazy(() => import('./screens/site/Privacy'));
const Terms = lazy(() => import('./screens/site/Terms'));
const Credits = lazy(() => import('./screens/site/Credits'));
// The facilitator debrief over the sample room (frontline readiness, 2026-11-13). Its own chunk, like the site pages.
const DebriefPage = lazy(() => import('./debrief/DebriefPage'));

// A path outside this set (a typo, a dead link, a deleted page) never reaches this SPA at all:
// the root 404.html is Vercel's own static 404 (filesystem-served, real 404 status, no rewrite
// involved). So this map only needs the five real pages a full navigation can land on.
const SITE_PAGES: Record<string, LazyExoticComponent<ComponentType>> = {
  '/about': About,
  '/disclaimer': Disclaimer,
  '/privacy': Privacy,
  '/terms': Terms,
  '/credits': Credits,
};

pauseEffectsWhenHidden();

let route: ReturnType<typeof resolveAppRoute> | null = null;
let routeError = '';
const initialUrl = new URL(window.location.href);
try { route = resolveAppRoute(initialUrl); }
catch (error) { routeError = error instanceof Error ? error.message : 'This room link is invalid.'; }
const undecided = route?.mode === 'host' && !initialUrl.searchParams.has('room');
const autoHost = Boolean(undecided && route && hasHostIntent(initialUrl));
if (autoHost && typeof window !== 'undefined' && route) {
  rememberHostTab(route.roomId);
  window.location.replace(withHostRoom(initialUrl, route.roomId).href);
}

// Perf pass (2026-11-12): the landing page warms /play, a full page load, into the cache once this page is idle (warm-solo.ts).
if (undecided && !autoHost) warmSoloRoute();

// A hosted show or a solo round warms its opening beds while its suite chunk loads (music-warm.ts). Nothing else does.
warmEarlyMusic(earlyWarmSurface({
  mode: route?.mode ?? null,
  undecided,
  redirecting: autoHost,
  sitePage: Boolean(SITE_PAGES[initialUrl.pathname]) || initialUrl.pathname === '/admin' || initialUrl.pathname === '/debrief',
}));

function App() {
  if (autoHost) return null;
  // The landing, solo and the site pages are one page (journey-nav.ts), so music can carry between them.
  if (journeyStart) return <JourneyRoot />;
  if (initialUrl.pathname === '/debrief') {
    return <ErrorBoundary><Suspense fallback={null}><DebriefPage /></Suspense></ErrorBoundary>;
  }
  if (initialUrl.pathname === '/admin') {
    return <ErrorBoundary><Suspense fallback={null}><Admin /></Suspense></ErrorBoundary>;
  }
  if (!route) return <DeviceLookRoot><main className="route-error"><h1>Check your room link</h1><p>{routeError}</p><a href="/join">Enter a room code</a></main></DeviceLookRoot>;
  if (undecided) {
    const openHost = () => {
      rememberHostTab(route.roomId);
      window.location.assign(withHostRoom(new URL(window.location.href), route.roomId).href);
    };
    const openJoin = () => window.location.assign(new URL('/join', window.location.origin));
    const openSolo = () => window.location.assign(new URL('/play', window.location.origin));
    return <ErrorBoundary><DeviceLookRoot><Entry onHost={openHost} onJoin={openJoin} onSolo={openSolo} /></DeviceLookRoot></ErrorBoundary>;
  }
  return (
    <ErrorBoundary>
        <Suspense fallback={route.mode === 'solo' ? <DeviceLookRoot><SoloLoading /></DeviceLookRoot> : null}>
          {route.mode === 'attendee' && <PhoneSuite roomId={route.roomId} />}
          {route.mode === 'remote' && <RemoteSuite roomId={route.roomId} />}
          {/* Solo, the landing screen and the site pages wear the look this device picked (2026-11-12). */}
          {route.mode === 'solo' && <DeviceLookRoot><SoloSuite /></DeviceLookRoot>}
          {route.mode === 'host' && <PresentationSuite roomId={route.roomId} />}
        </Suspense>
    </ErrorBoundary>
  );
}

/** Which page of the in-page journey a path is, or null for anything that stays a full page load. */
function classifyJourney(path: string): JourneyPage | null {
  if (path === '/') return 'landing';
  if (path === '/play') return 'solo';
  if (SITE_PAGES[path]) return 'site';
  return null;
}

// The journey starts only from one of its own pages, never from a host, join, remote or review address.
const journeyStart = !autoHost && (
  Boolean(SITE_PAGES[initialUrl.pathname])
  || route?.mode === 'solo'
  || Boolean(undecided && initialUrl.pathname === '/')
);
if (journeyStart) {
  configureJourney(classifyJourney);
  installJourneyNavigation();
}

const openHostFromJourney = () => {
  const hostRoute = route?.mode === 'host' ? route : resolveAppRoute(new URL('/', window.location.origin));
  rememberHostTab(hostRoute.roomId);
  window.location.assign(withHostRoom(new URL('/', window.location.origin), hostRoute.roomId).href);
};
const openJoinFromJourney = () => window.location.assign(new URL('/join', window.location.origin));
const openSoloInJourney = () => {
  if (!navigateInJourney('/play')) window.location.assign(new URL('/play', window.location.origin));
};

function JourneyRoot() {
  const path = useJourneyPath();
  const page = classifyJourney(path);
  // One look root for the whole journey (#90), so this device's look holds across every move in place.
  const SitePageComponent = page === 'site' ? SITE_PAGES[path]! : null;
  return (
    <ErrorBoundary>
      <DeviceLookRoot>
        {SitePageComponent ? <Suspense fallback={null}><SitePageComponent key={path} /></Suspense>
          : page === 'solo' ? <Suspense fallback={<SoloLoading />}><SoloSuite /></Suspense>
          : <Entry onHost={openHostFromJourney} onJoin={openJoinFromJourney} onSolo={openSoloInJourney} />}
      </DeviceLookRoot>
    </ErrorBoundary>
  );
}

export default App;

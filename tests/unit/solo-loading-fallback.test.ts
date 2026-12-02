import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../../src/App.tsx', import.meta.url), 'utf8');
const loading = readFileSync(new URL('../../src/solo/SoloLoading.tsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('../../src/solo/solo-loading.css', import.meta.url), 'utf8');

test('solo route has a real fallback in both the journey and direct route', () => {
  assert.match(app, /import \{ SoloLoading \} from '\.\/solo\/SoloLoading';/);
  assert.match(app, /route\.mode === 'solo' \? <DeviceLookRoot><SoloLoading \/><\/DeviceLookRoot> : null/);
  assert.match(app, /page === 'solo' \? <Suspense fallback={<SoloLoading \/>}><SoloSuite \/><\/Suspense>/);
});

test('the loading placeholder is a noninteractive topic layout, not a blank page', () => {
  assert.match(loading, /aria-busy="true"/);
  assert.match(loading, /className="solo-loading__rows" aria-hidden="true"/);
  assert.match(loading, /className="solo-loading__intro"/);
  assert.match(css, /\.solo-loading__row \{\s*height: 64px;/);
  assert.doesNotMatch(loading, /<button|<a /);
});

test('Loading topics appears after one second, with no motion or raw network error', () => {
  assert.match(loading, /window\.setTimeout\(\(\) => setShowStatus\(true\), 1000\)/);
  assert.match(loading, /window\.clearTimeout\(timer\)/);
  assert.match(loading, /role="status" aria-live="polite"/);
  assert.match(loading, /showStatus \? 'Loading topics' : ''/);
  // Comments can describe motion without introducing any animated CSS rule.
  const activeCss = css.replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(activeCss, /animation\s*:/);
  assert.doesNotMatch(loading, /error\.message|Failed to fetch/);
});

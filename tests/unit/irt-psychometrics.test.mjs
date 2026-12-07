import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import {
  DEFAULT_ORDINAL_LEVELS,
  irtProbability2PL,
  irtFisherInformation2PL,
  irtTestInformation,
  estimateAbilityMAP,
  selectNextItemMFI,
  cohenWeightedKappa,
} from '../../src/irtPsychometrics.mjs';

test('2PL IRT item response probability and Fisher information satisfy exact analytical identities', () => {
  assert.equal(irtProbability2PL(1.2, 1.8, 1.2), 0.5);
  assert.ok(irtProbability2PL(2.0, 1.5, 0.5) > 0.5);
  assert.ok(irtProbability2PL(-1.0, 1.5, 0.5) < 0.5);

  // Symmetry: P(b + d) + P(b - d) = 1
  for (const delta of [0.25, 1.1, 3.7, 50, 500]) {
    const pHigh = irtProbability2PL(0.5 + delta, 1.4, 0.5);
    const pLow = irtProbability2PL(0.5 - delta, 1.4, 0.5);
    assert.ok(Number.isFinite(pHigh) && Number.isFinite(pLow));
    assert.ok(Math.abs(pHigh + pLow - 1) < 1e-12);
  }

  // Fisher information attains unique peak a^2 / 4 at theta = b and is symmetric around b
  const a = 1.6;
  const b = -0.4;
  const peak = irtFisherInformation2PL(b, a, b);
  assert.ok(Math.abs(peak - (a * a) / 4) < 1e-12);
  assert.ok(Math.abs(irtFisherInformation2PL(b + 0.9, a, b) - irtFisherInformation2PL(b - 0.9, a, b)) < 1e-12);
  assert.ok(irtFisherInformation2PL(b + 0.9, a, b) < peak);

  const testInfo = irtTestInformation(0, [{ a: 1.0, b: 0 }, { a: 2.0, b: 0 }]);
  assert.ok(Math.abs(testInfo - (0.25 + 1.0)) < 1e-12);

  assert.throws(() => irtProbability2PL(0, 0, 0), /discrimination/i);
  assert.throws(() => irtProbability2PL(0, -1.2, 0), /discrimination/i);
});

test('MAP Newton-Raphson learner ability estimator converges finite and unique on all-correct, all-wrong, and mixed streaks', () => {
  // Empty response history returns exact Gaussian prior N(0, 1)
  const empty = estimateAbilityMAP([]);
  assert.equal(empty.converged, true);
  assert.equal(empty.theta, 0);
  assert.equal(empty.standardError, 1);

  const items = [
    { a: 1.2, b: -1.0 },
    { a: 1.5, b: -0.3 },
    { a: 1.4, b: 0.4 },
    { a: 1.8, b: 1.1 },
    { a: 1.3, b: 1.8 },
  ];

  // All-wrong streak (where unregularized MLE diverges to -Infinity) converges finite and negative
  const allWrong = estimateAbilityMAP(items.map((it) => ({ ...it, correct: 0 })));
  assert.equal(allWrong.converged, true);
  assert.ok(Number.isFinite(allWrong.theta) && allWrong.theta < -1.0);
  assert.ok(allWrong.gradientNorm < 1e-9);
  assert.ok(allWrong.standardError > 0 && allWrong.standardError < 1);

  // All-correct streak (where unregularized MLE diverges to +Infinity) converges finite and positive
  const allCorrect = estimateAbilityMAP(items.map((it) => ({ ...it, correct: 1 })));
  assert.equal(allCorrect.converged, true);
  assert.ok(Number.isFinite(allCorrect.theta) && allCorrect.theta > 1.0);
  assert.ok(allCorrect.gradientNorm < 1e-9);
  assert.ok(allCorrect.standardError > 0 && allCorrect.standardError < 1);

  // Monotonicity: more correct responses strictly increase MAP ability estimate
  let prevTheta = allWrong.theta;
  for (let k = 1; k <= items.length; k += 1) {
    const streak = estimateAbilityMAP(items.map((it, idx) => ({ ...it, correct: idx < k ? 1 : 0 })));
    assert.equal(streak.converged, true);
    assert.ok(streak.theta > prevTheta, `expected theta for ${k} correct (${streak.theta}) > ${prevTheta}`);
    prevTheta = streak.theta;
  }

  // Unique global optimum regardless of initialTheta starting point
  const mixed = items.map((it, idx) => ({ ...it, correct: idx % 2 === 0 }));
  const fromLow = estimateAbilityMAP(mixed, { initialTheta: -4.5 });
  const fromHigh = estimateAbilityMAP(mixed, { initialTheta: 4.5 });
  assert.ok(Math.abs(fromLow.theta - fromHigh.theta) < 1e-9);
});

test('Maximum Fisher Information adaptive selector maximizes information while honoring concept-coverage constraints', () => {
  const pool = [
    { id: 'q-easy', a: 1.2, b: -1.5, conceptId: 'flu-age', kind: 'binary' },
    { id: 'q-match-low-a', a: 1.0, b: 0.2, conceptId: 'rsv-window', kind: 'binary' },
    { id: 'q-match-high-a', a: 2.0, b: 0.2, conceptId: 'zoster-doses', kind: 'choice' },
    { id: 'q-dup-concept', a: 2.4, b: 0.2, conceptId: 'zoster-doses', kind: 'binary' },
    { id: 'q-hard', a: 1.5, b: 2.1, conceptId: 'hepb-series', kind: 'estimate' },
  ];

  // At theta = 0.2, q-dup-concept has highest Fisher info (a=2.4 at b=0.2)
  const pick1 = selectNextItemMFI(pool, 0.2);
  assert.equal(pick1.item?.id, 'q-dup-concept');

  // Once zoster-doses is covered, avoidConceptRepeat blocks q-match-high-a even though it was not administered by id
  const pick2 = selectNextItemMFI(pool, 0.2, {
    administeredIds: ['q-dup-concept'],
    coveredConcepts: ['zoster-doses'],
  });
  assert.equal(pick2.item?.id, 'q-match-low-a');

  // Required uncovered concepts take priority so topic coverage guarantees hold
  const pickRequired = selectNextItemMFI(pool, 0.2, {
    administeredIds: ['q-dup-concept'],
    coveredConcepts: ['zoster-doses'],
    requiredConcepts: ['zoster-doses', 'hepb-series'],
  });
  assert.equal(pickRequired.item?.id, 'q-hard');

  // Disallowed kind filter works cleanly
  const pickNonBinary = selectNextItemMFI(pool, 0.2, { disallowedKinds: ['binary'] });
  assert.equal(pickNonBinary.item?.id, 'q-match-high-a');
});

test('Quadratic-weighted Cohen kappa distinguishes adjacent splits from multi-step ordinal disagreements and matches shipped metadata', () => {
  assert.deepEqual(DEFAULT_ORDINAL_LEVELS, ['easy', 'medium', 'hard', 'expert']);

  // Perfect agreement -> kappa = 1
  const perfect = cohenWeightedKappa([
    ['easy', 'easy'],
    ['medium', 'medium'],
    ['hard', 'hard'],
    ['expert', 'expert'],
  ]);
  assert.equal(perfect.kappa, 1);
  assert.equal(perfect.exactAgreement, 1);
  assert.equal(perfect.withinOneLevelAgreement, 1);

  // Adjacent disagreement vs 3-step extreme disagreement with identical exact agreement (50%)
  const adjacentSplit = cohenWeightedKappa([
    ['easy', 'easy'],
    ['expert', 'expert'],
    ['easy', 'medium'],
    ['medium', 'easy'],
  ]);
  const extremeSplit = cohenWeightedKappa([
    ['easy', 'easy'],
    ['expert', 'expert'],
    ['easy', 'expert'],
    ['expert', 'easy'],
  ]);
  assert.equal(adjacentSplit.exactAgreement, 0.5);
  assert.equal(extremeSplit.exactAgreement, 0.5);
  assert.ok(
    adjacentSplit.kappa > extremeSplit.kappa,
    `quadratic kappa must penalize 3-step splits (${extremeSplit.kappa}) much more heavily than 1-step splits (${adjacentSplit.kappa})`,
  );
  // 2 exact + 2 opposite on uniform easy/expert marginals equals exact chance expectation (kappa = 0)
  assert.ok(Math.abs(extremeSplit.kappa) < 1e-12);
  // Systematic opposite disagreement yields strictly negative kappa
  const systematicDisagreement = cohenWeightedKappa([
    ['easy', 'expert'],
    ['expert', 'easy'],
    ['easy', 'expert'],
    ['expert', 'expert'],
  ]);
  assert.ok(systematicDisagreement.kappa < 0);

  // Verify against the 144 shipped question metadata records in content/bank/metadata/*.json
  const files = readdirSync('content/bank/metadata').filter((f) => f.endsWith('.json')).sort();
  const shippedPairs = [];
  for (const file of files) {
    const records = JSON.parse(readFileSync(`content/bank/metadata/${file}`, 'utf8'));
    for (const rec of Object.values(records)) {
      const a = rec.difficulty?.ratings?.find((r) => r.role === 'rater-a')?.level;
      const b = rec.difficulty?.ratings?.find((r) => r.role === 'rater-b')?.level;
      if (a && b) shippedPairs.push([a, b]);
    }
  }
  assert.equal(shippedPairs.length, 144);

  const shippedLinear = cohenWeightedKappa(shippedPairs, { weighting: 'linear' });
  const shippedQuadratic = cohenWeightedKappa(shippedPairs, { weighting: 'quadratic' });
  assert.ok(Math.abs(shippedLinear.exactAgreement - 121 / 144) < 1e-12);
  assert.equal(shippedLinear.withinOneLevelAgreement, 1);
  // Matches README reported linear-weighted Cohen's kappa of 0.81!
  assert.ok(Math.abs(shippedLinear.kappa - 0.81) < 0.01, `expected linear kappa ~0.81, got ${shippedLinear.kappa}`);
  // Because all 23 splits on the 144 records are within 1 level (0 two-level or three-level splits), quadratic kappa > linear kappa!
  assert.ok(Math.abs(shippedQuadratic.kappa - 0.8750377301539389) < 1e-12);
  assert.ok(shippedQuadratic.kappa > shippedLinear.kappa);
  assert.ok(shippedQuadratic.standardError > 0 && shippedQuadratic.standardError < 0.1);
});

test('simulated adaptive testing loop shrinks posterior standard error monotonically without concept repeats', () => {
  const bank = [
    { id: 'i1', a: 1.4, b: -1.6, conceptId: 'c1' },
    { id: 'i2', a: 1.7, b: -0.8, conceptId: 'c2' },
    { id: 'i3', a: 1.9, b: 0.0, conceptId: 'c3' },
    { id: 'i3-alt', a: 2.1, b: 0.05, conceptId: 'c3' },
    { id: 'i4', a: 1.6, b: 0.8, conceptId: 'c4' },
    { id: 'i5', a: 1.5, b: 1.5, conceptId: 'c5' },
  ];

  const trueTheta = 0.7;
  const administeredIds = [];
  const coveredConcepts = [];
  const responses = [];
  let current = estimateAbilityMAP([]);

  for (let step = 0; step < 5; step += 1) {
    const next = selectNextItemMFI(bank, current.theta, { administeredIds, coveredConcepts });
    assert.ok(next.item !== null);
    assert.equal(coveredConcepts.includes(next.item.conceptId), false);
    administeredIds.push(next.item.id);
    coveredConcepts.push(next.item.conceptId);
    const correct = irtProbability2PL(trueTheta, next.item.a, next.item.b) >= 0.5 ? 1 : 0;
    responses.push({ a: next.item.a, b: next.item.b, correct });
    const updated = estimateAbilityMAP(responses);
    assert.equal(updated.converged, true);
    assert.ok(updated.standardError < current.standardError);
    current = updated;
  }

  // All 5 distinct concepts are now covered, so the remaining alternate for c3 is blocked
  const exhausted = selectNextItemMFI(bank, current.theta, { administeredIds, coveredConcepts });
  assert.equal(exhausted.item, null);
  assert.equal(exhausted.candidateCount, 0);
});

test('safeguarded MAP handles steep discrimination (a = 12) and kappa handles single-category concentration', () => {
  const steep = estimateAbilityMAP([
    { a: 12.0, b: -0.5, correct: 1 },
    { a: 12.0, b: 0.5, correct: 0 },
  ], { initialTheta: 8.0 });
  assert.equal(steep.converged, true);
  assert.ok(Math.abs(steep.theta) < 1e-6);

  const singleCat = cohenWeightedKappa([
    { raterA: 'easy', raterB: 'easy' },
    { raterA: 'easy', raterB: 'easy' },
  ]);
  assert.equal(singleCat.kappa, 1);
  assert.equal(singleCat.degenerateSingleCategory, true);
});


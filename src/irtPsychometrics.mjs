// 2-Parameter Logistic Item Response Theory (2PL IRT) and ordinal rater-agreement
// psychometrics engine. Zero runtime dependencies.

export const DEFAULT_ORDINAL_LEVELS = Object.freeze(['easy', 'medium', 'hard', 'expert']);

function assertItemParameters(theta, a, b) {
  if (!Number.isFinite(theta)) {
    throw new RangeError(`Ability theta must be a finite number, got ${String(theta)}`);
  }
  if (!Number.isFinite(a) || a <= 0) {
    throw new RangeError(`Item discrimination a must be positive and finite, got ${String(a)}`);
  }
  if (!Number.isFinite(b)) {
    throw new RangeError(`Item difficulty b must be a finite number, got ${String(b)}`);
  }
}

function softplus(x) {
  const absX = Math.abs(x);
  return Math.max(x, 0) + Math.log1p(Math.exp(-absX));
}

export function irtProbability2PL(theta, a, b) {
  assertItemParameters(theta, a, b);
  const z = a * (theta - b);
  if (z >= 0) {
    return 1 / (1 + Math.exp(-z));
  }
  const expZ = Math.exp(z);
  return expZ / (1 + expZ);
}

export function irtFisherInformation2PL(theta, a, b) {
  const p = irtProbability2PL(theta, a, b);
  return a * a * p * (1 - p);
}

export function irtTestInformation(theta, items) {
  if (!Number.isFinite(theta)) {
    throw new RangeError(`Ability theta must be a finite number, got ${String(theta)}`);
  }
  let total = 0;
  for (const item of items) {
    total += irtFisherInformation2PL(theta, item.a, item.b);
  }
  return total;
}

function evaluateMapObjective(theta, normalizedResponses, priorMean, invPriorVar) {
  const diff = theta - priorMean;
  let logPosterior = -0.5 * diff * diff * invPriorVar;
  let gradient = -diff * invPriorVar;
  let fisherSum = 0;

  for (const item of normalizedResponses) {
    const z = item.a * (theta - item.b);
    const p = z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z));
    if (item.x === 1) {
      logPosterior -= softplus(-z);
    } else {
      logPosterior -= softplus(z);
    }
    gradient += item.a * (item.x - p);
    fisherSum += item.a * item.a * p * (1 - p);
  }

  const posteriorInformation = invPriorVar + fisherSum;
  return {
    logPosterior,
    gradient,
    posteriorInformation,
  };
}

export function estimateAbilityMAP(responses, options = {}) {
  const priorMean = options.priorMean ?? 0;
  const priorSd = options.priorSd ?? 1;
  const initialTheta = options.initialTheta ?? priorMean;
  const tolerance = options.tolerance ?? 1e-10;
  const maxIterations = options.maxIterations ?? 60;

  if (!Number.isFinite(priorMean)) {
    throw new RangeError('priorMean must be finite');
  }
  if (!Number.isFinite(priorSd) || priorSd <= 0) {
    throw new RangeError('priorSd must be positive and finite');
  }
  if (!Number.isFinite(initialTheta)) {
    throw new RangeError('initialTheta must be finite');
  }
  if (!Number.isFinite(tolerance) || tolerance <= 0) {
    throw new RangeError('tolerance must be positive and finite');
  }
  if (!Number.isInteger(maxIterations) || maxIterations < 1) {
    throw new RangeError('maxIterations must be a positive integer');
  }

  const normalizedResponses = responses.map((entry) => {
    assertItemParameters(0, entry.a, entry.b);
    const x = entry.correct === true || entry.correct === 1
      ? 1
      : entry.correct === false || entry.correct === 0
        ? 0
        : NaN;
    if (Number.isNaN(x)) {
      throw new RangeError('Response correct value must be boolean, 0 or 1');
    }
    return { a: entry.a, b: entry.b, x };
  });

  const invPriorVar = 1 / (priorSd * priorSd);
  if (normalizedResponses.length === 0) {
    return {
      theta: priorMean,
      standardError: priorSd,
      posteriorInformation: invPriorVar,
      iterations: 0,
      converged: true,
      logPosterior: 0,
      gradientNorm: 0,
    };
  }

  let theta = initialTheta;
  let state = evaluateMapObjective(theta, normalizedResponses, priorMean, invPriorVar);
  let iterations = 0;
  let converged = Math.abs(state.gradient) <= tolerance;

  while (!converged && iterations < maxIterations) {
    iterations += 1;
    const rawStep = state.gradient / state.posteriorInformation;
    // Safeguarded step cap plus Armijo backtracking guarantees strict ascent on concave log-posterior.
    const maxStep = 4.0;
    const baseStep = Math.abs(rawStep) > maxStep ? Math.sign(rawStep) * maxStep : rawStep;

    let stepScale = 1.0;
    let nextTheta = theta + baseStep;
    let nextState = evaluateMapObjective(nextTheta, normalizedResponses, priorMean, invPriorVar);
    while (nextState.logPosterior < state.logPosterior && stepScale > 1e-8) {
      stepScale *= 0.5;
      nextTheta = theta + stepScale * baseStep;
      nextState = evaluateMapObjective(nextTheta, normalizedResponses, priorMean, invPriorVar);
    }

    const deltaTheta = Math.abs(nextTheta - theta);
    theta = nextTheta;
    state = nextState;

    if (Math.abs(state.gradient) <= tolerance || deltaTheta <= tolerance * 0.1) {
      converged = Math.abs(state.gradient) <= Math.max(tolerance, 1e-8);
      if (converged) break;
    }
  }

  return {
    theta,
    standardError: 1 / Math.sqrt(state.posteriorInformation),
    posteriorInformation: state.posteriorInformation,
    iterations,
    converged,
    logPosterior: state.logPosterior,
    gradientNorm: Math.abs(state.gradient),
  };
}

export function selectNextItemMFI(items, theta, constraints = {}) {
  if (!Number.isFinite(theta)) {
    throw new RangeError(`Ability theta must be finite, got ${String(theta)}`);
  }
  const administered = new Set(constraints.administeredIds ?? []);
  const coveredConcepts = new Set(constraints.coveredConcepts ?? []);
  const disallowedKinds = new Set(constraints.disallowedKinds ?? []);
  const avoidConceptRepeat = constraints.avoidConceptRepeat ?? true;
  const requiredConcepts = [...new Set(constraints.requiredConcepts ?? [])];

  const eligible = items.filter((item) => {
    if (!item || typeof item.id !== 'string' || administered.has(item.id)) return false;
    if (item.kind && disallowedKinds.has(item.kind)) return false;
    if (avoidConceptRepeat && item.conceptId && coveredConcepts.has(item.conceptId)) return false;
    return true;
  });

  if (eligible.length === 0) {
    return {
      item: null,
      information: 0,
      probability: null,
      candidateCount: 0,
    };
  }

  const uncoveredRequired = new Set(requiredConcepts.filter((c) => !coveredConcepts.has(c)));
  let pool = eligible;
  if (uncoveredRequired.size > 0) {
    const matchingRequired = eligible.filter((item) => item.conceptId && uncoveredRequired.has(item.conceptId));
    if (matchingRequired.length > 0) {
      pool = matchingRequired;
    }
  }

  let bestItem = null;
  let bestInfo = -1;
  let bestProb = 0.5;
  let bestDiffGap = Infinity;

  for (const candidate of pool) {
    const prob = irtProbability2PL(theta, candidate.a, candidate.b);
    const info = candidate.a * candidate.a * prob * (1 - prob);
    const diffGap = Math.abs(candidate.b - theta);

    const isBetter =
      info > bestInfo + 1e-12
      || (Math.abs(info - bestInfo) <= 1e-12 && diffGap < bestDiffGap - 1e-12)
      || (
        Math.abs(info - bestInfo) <= 1e-12
        && Math.abs(diffGap - bestDiffGap) <= 1e-12
        && bestItem !== null
        && candidate.id.localeCompare(bestItem.id) < 0
      );

    if (bestItem === null || isBetter) {
      bestItem = candidate;
      bestInfo = info;
      bestProb = prob;
      bestDiffGap = diffGap;
    }
  }

  return {
    item: bestItem,
    information: bestInfo,
    probability: bestProb,
    candidateCount: pool.length,
  };
}

function disagreementWeight(i, j, categoryCount, weighting) {
  if (i === j || categoryCount <= 1) return 0;
  const span = categoryCount - 1;
  if (weighting === 'unweighted') return 1;
  if (weighting === 'linear') return Math.abs(i - j) / span;
  const d = (i - j) / span;
  return d * d;
}

export function cohenWeightedKappa(pairs, options = {}) {
  const categories = options.categories ?? DEFAULT_ORDINAL_LEVELS;
  const weighting = options.weighting ?? 'quadratic';
  if (categories.length < 2) {
    throw new RangeError('cohenWeightedKappa requires at least 2 ordered categories');
  }
  if (weighting !== 'quadratic' && weighting !== 'linear' && weighting !== 'unweighted') {
    throw new RangeError(`Unsupported weighting "${String(weighting)}"`);
  }
  if (!Array.isArray(pairs) || pairs.length === 0) {
    throw new RangeError('cohenWeightedKappa requires a non-empty array of rating pairs');
  }

  const kCount = categories.length;
  const indexByCategory = new Map(categories.map((cat, idx) => [cat, idx]));
  const matrix = Array.from({ length: kCount }, () => Array(kCount).fill(0));
  const rowTotals = Array(kCount).fill(0);
  const colTotals = Array(kCount).fill(0);

  let exactHits = 0;
  let withinOneHits = 0;

  for (const entry of pairs) {
    const raterA = Array.isArray(entry) ? entry[0] : entry.raterA;
    const raterB = Array.isArray(entry) ? entry[1] : entry.raterB;
    const i = indexByCategory.get(raterA);
    const j = indexByCategory.get(raterB);
    if (i === undefined || j === undefined) {
      throw new RangeError(`Unknown rating category pair (${String(raterA)}, ${String(raterB)})`);
    }
    matrix[i][j] += 1;
    rowTotals[i] += 1;
    colTotals[j] += 1;
    if (i === j) exactHits += 1;
    if (Math.abs(i - j) <= 1) withinOneHits += 1;
  }

  const n = pairs.length;
  let observedDisagreement = 0;
  let expectedDisagreement = 0;
  const agreementWeights = Array.from({ length: kCount }, (_, i) =>
    Array.from({ length: kCount }, (__, j) => 1 - disagreementWeight(i, j, kCount, weighting)),
  );

  for (let i = 0; i < kCount; i += 1) {
    for (let j = 0; j < kCount; j += 1) {
      const wDis = 1 - agreementWeights[i][j];
      const pObs = matrix[i][j] / n;
      const pExp = (rowTotals[i] / n) * (colTotals[j] / n);
      observedDisagreement += wDis * pObs;
      expectedDisagreement += wDis * pExp;
    }
  }

  if (expectedDisagreement <= 1e-15) {
    return {
      n,
      categories: [...categories],
      weighting,
      kappa: observedDisagreement <= 1e-15 ? 1 : 0,
      standardError: 0,
      exactAgreement: exactHits / n,
      withinOneLevelAgreement: withinOneHits / n,
      observedDisagreement,
      expectedDisagreement,
      matrix,
      degenerateSingleCategory: true,
    };
  }

  const kappa = 1 - observedDisagreement / expectedDisagreement;

  // Fleiss, Cohen and Everitt (1969) large-sample asymptotic standard error for weighted kappa.
  const pObsAgree = 1 - observedDisagreement;
  const pExpAgree = 1 - expectedDisagreement;
  const rowMeanWeights = Array(kCount).fill(0);
  const colMeanWeights = Array(kCount).fill(0);

  for (let i = 0; i < kCount; i += 1) {
    for (let j = 0; j < kCount; j += 1) {
      rowMeanWeights[i] += agreementWeights[i][j] * (colTotals[j] / n);
      colMeanWeights[j] += agreementWeights[i][j] * (rowTotals[i] / n);
    }
  }

  let sumTerm = 0;
  for (let i = 0; i < kCount; i += 1) {
    for (let j = 0; j < kCount; j += 1) {
      const pij = matrix[i][j] / n;
      if (pij === 0) continue;
      const bracket =
        agreementWeights[i][j] * (1 - pExpAgree)
        - (rowMeanWeights[i] + colMeanWeights[j]) * (1 - pObsAgree);
      sumTerm += pij * bracket * bracket;
    }
  }
  const correction = pObsAgree * pExpAgree - 2 * pExpAgree + pObsAgree;
  const denom = n * Math.pow(1 - pExpAgree, 4);
  const variance = denom > 0 ? Math.max(0, (sumTerm - correction * correction) / denom) : 0;

  return {
    n,
    categories: [...categories],
    weighting,
    kappa,
    standardError: Math.sqrt(variance),
    exactAgreement: exactHits / n,
    withinOneLevelAgreement: withinOneHits / n,
    observedDisagreement,
    expectedDisagreement,
    matrix,
  };
}

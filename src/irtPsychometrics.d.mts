export const DEFAULT_ORDINAL_LEVELS: readonly ['easy', 'medium', 'hard', 'expert'];

export interface IrtResponseItem {
  a: number;
  b: number;
  correct: boolean | 0 | 1;
}

export interface MapEstimateOptions {
  priorMean?: number;
  priorSd?: number;
  initialTheta?: number;
  tolerance?: number;
  maxIterations?: number;
}

export interface MapEstimateResult {
  theta: number;
  standardError: number;
  posteriorInformation: number;
  iterations: number;
  converged: boolean;
  logPosterior: number;
  gradientNorm: number;
}

export interface AdaptiveBankItem {
  id: string;
  a: number;
  b: number;
  conceptId?: string;
  kind?: string;
}

export interface AdaptiveSelectionConstraints {
  administeredIds?: Iterable<string>;
  coveredConcepts?: Iterable<string>;
  requiredConcepts?: Iterable<string>;
  avoidConceptRepeat?: boolean;
  disallowedKinds?: Iterable<string>;
}

export interface AdaptiveSelectionResult<T extends AdaptiveBankItem = AdaptiveBankItem> {
  item: T | null;
  information: number;
  probability: number | null;
  candidateCount: number;
}

export type RatingPair<C extends string = string> = readonly [C, C] | { raterA: C; raterB: C };

export interface WeightedKappaOptions<C extends string = string> {
  categories?: readonly C[];
  weighting?: 'quadratic' | 'linear' | 'unweighted';
}

export interface WeightedKappaResult<C extends string = string> {
  n: number;
  categories: readonly C[];
  weighting: 'quadratic' | 'linear' | 'unweighted';
  kappa: number;
  standardError: number;
  exactAgreement: number;
  withinOneLevelAgreement: number;
  observedDisagreement: number;
  expectedDisagreement: number;
  matrix: number[][];
  degenerateSingleCategory?: boolean;
}

export function irtProbability2PL(theta: number, a: number, b: number): number;
export function irtFisherInformation2PL(theta: number, a: number, b: number): number;
export function irtTestInformation(theta: number, items: readonly { a: number; b: number }[]): number;
export function estimateAbilityMAP(responses: readonly IrtResponseItem[], options?: MapEstimateOptions): MapEstimateResult;
export function selectNextItemMFI<T extends AdaptiveBankItem>(
  items: readonly T[],
  theta: number,
  constraints?: AdaptiveSelectionConstraints,
): AdaptiveSelectionResult<T>;
export function cohenWeightedKappa<C extends string = string>(
  pairs: readonly RatingPair<C>[],
  options?: WeightedKappaOptions<C>,
): WeightedKappaResult<C>;

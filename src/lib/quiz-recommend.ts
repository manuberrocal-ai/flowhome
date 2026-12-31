import { documentedRole } from './buying-fit.ts';
import { lampFit } from './lamp-fit.ts';
import { rentalFit } from './rental-fit.ts';
import { applyVerifiedCompatibility, type CompatibilityEnvironment } from './blocks/block9/compatibility-adapter.ts';
import { forCompatibilitySurface } from './blocks/block9/runtime.ts';
import { getCommerceData, type CommerceProduct } from './commerce-data.ts';
import { getInstallationEvidence, matchesInstallationPreference, INSTALLATION_LABELS } from './product-installation.ts';
import { getFeatureEvidenceLabel, hasFeatureEvidence, type FeatureEvidenceState } from './product-feature-evidence.ts';
import {readBudgetCode} from './buyer-budget.ts';
export type QuizGoal = 'security' | 'comfort' | 'cleaning' | 'energy' | 'entertainment';
export type QuizPriority = QuizGoal;
export type QuizEcosystem = 'alexa' | 'google' | 'apple' | 'smartthings' | 'open';
export type QuizBudget = `under${number}` | 'open';
export type QuizInstallation = 'plug-and-play' | 'light-setup' | 'advanced';
export type QuizExtraPriority = 'privacy' | 'local-control' | 'ease-of-use' | 'best-value' | 'open';
export type QuizStepKey = QuizGoal | QuizEcosystem | QuizBudget | QuizInstallation | QuizExtraPriority;

export const GOAL_QUIZ_OPTIONS: ReadonlyArray<{ id: QuizGoal; heading: string; description: string; categories: ReadonlyArray<string> }> = [
  { id: 'security', heading: 'Security', description: 'Doorbells, cameras, locks, motion sensors, and garage access.', categories: ['video-doorbell', 'security-camera', 'smart-lock', 'motion-sensor', 'garage-door-opener'] },
  { id: 'comfort', heading: 'Comfort', description: 'Temperature, lighting, plugs, blinds, and cleaner air.', categories: ['smart-thermostat', 'smart-blinds', 'air-purifier', 'smart-lighting', 'smart-plug'] },
  { id: 'cleaning', heading: 'Cleaning', description: 'Robot vacuums for recurring floor care.', categories: ['robot-vacuum'] },
  { id: 'energy', heading: 'Energy', description: 'Thermostats, plugs, lights, and blinds to manage routines.', categories: ['smart-thermostat', 'smart-plug', 'smart-lighting', 'smart-blinds'] },
  { id: 'entertainment', heading: 'Entertainment', description: 'Speakers, displays, and lighting for shared spaces.', categories: ['smart-speaker', 'smart-display', 'smart-lighting'] },
];

// Retained as an alias for callers of the former three-question API.
export const PRIORITY_QUIZ_OPTIONS = GOAL_QUIZ_OPTIONS;

// Keep the room's original task when several devices share the same broad goal.
const spaceCategory = new Map(Object.entries({
  lamp:'smart-lighting', bedside:'smart-lighting', blinds:'smart-blinds', air:'air-purifier',
  lock:'smart-lock', doorbell:'video-doorbell', camera:'security-camera', garage:'garage-door-opener'
}));
export function acceptsQuizSpace(goal: QuizGoal | '', space: string) {
  if (!space || space === 'rental' || space === 'echo') return true;
  if (space === 'movie') return !goal || goal === 'entertainment';
  const required = spaceCategory.get(space);
  return Boolean(required && (!goal || GOAL_QUIZ_OPTIONS.some(item => item.id === goal && item.categories.includes(required))));
}

export function matchesQuizSpace(product: QuizProduct, goal: QuizGoal | '', space: string, now = new Date()) {
  if (!acceptsQuizSpace(goal,space)) return false;
  if (space === 'movie') return product.category === 'smart-lighting' && product.slug === 'philips-hue-white-color-starter-kit';
  if (space === 'lamp') return Boolean(lampFit(product));
  if (space === 'bedside') return ['philips-hue-white-color-starter-kit','wyze-bulb-color'].includes(product.slug);
  if (spaceCategory.has(space)) return product.category === spaceCategory.get(space);
  const speaker = ['smart-display','smart-speaker'].includes(product.category);
  if (space === 'echo') return !speaker && matchesEcosystem(product,'alexa');
  if (goal === 'entertainment' && !speaker) return false;
  return space !== 'rental' || Boolean(rentalFit(product,now));
}

export const ECOSYSTEM_QUIZ_OPTIONS: ReadonlyArray<{ id: QuizEcosystem; heading: string; description: string }> = [
  { id: 'alexa', heading: 'Alexa', description: 'Use source-backed Alexa signals when available; check supported functions and setup conditions.' },
  { id: 'google', heading: 'Google Home', description: 'Use source-backed Google Home signals when available; check supported functions and setup conditions.' },
  { id: 'apple', heading: 'Apple Home', description: 'Use source-backed Apple Home signals when available; check supported functions and setup conditions.' },
  { id: 'smartthings', heading: 'SmartThings', description: 'Require a documented SmartThings function. A radio or hub alone does not establish accessory support.' },
  { id: 'open', heading: 'No preference', description: 'Keep ecosystem compatibility open.' },
];

export const BUDGET_QUIZ_OPTIONS: ReadonlyArray<{ id: QuizBudget; heading: string; description: string; maxPrice?: number }> = [
  { id: 'under50', heading: 'Up to $50', description: 'Only match models with a verified price of $50 or less.', maxPrice: 50 },
  { id: 'under150', heading: 'Up to $150', description: 'Only match models with a verified price of $150 or less.', maxPrice: 150 },
  { id: 'open', heading: 'No budget limit', description: 'Include models that still need a price check.' },
];

export const INSTALLATION_QUIZ_OPTIONS: ReadonlyArray<{ id: QuizInstallation; heading: string; description: string }> = [
  { id: 'plug-and-play', heading: 'Power and app setup', description: 'Prefer documented setup without wiring or mounting work. An app or account may still be needed.' },
  { id: 'light-setup', heading: 'Some mounting is OK', description: 'Also consider documented mounting or guided setup, without household wiring work.' },
  { id: 'advanced', heading: 'Open to installation work', description: 'Also consider wiring or detailed fit checks. Review manufacturer instructions and professional help needs.' },
];

export const EXTRA_PRIORITY_QUIZ_OPTIONS: ReadonlyArray<{ id: QuizExtraPriority; heading: string; description: string }> = [
  { id: 'privacy', heading: 'Privacy', description: 'This quiz does not rank privacy. Review data collection and account or cloud requirements.' },
  { id: 'local-control', heading: 'Local control', description: 'This quiz does not rank offline operation. Check which functions work without internet and what hub is needed.' },
  { id: 'ease-of-use', heading: 'Ease of use', description: 'This quiz does not rank ease of use. Review the documented installation checks for each model.' },
  { id: 'best-value', heading: 'Compare value', description: 'Consider value only when both current prices and owner ratings are available.' },
  { id: 'open', heading: 'No extra priority', description: 'Use just my first four answers.' },
];

export const QUIZ_OPTION_GROUPS = [GOAL_QUIZ_OPTIONS, ECOSYSTEM_QUIZ_OPTIONS, BUDGET_QUIZ_OPTIONS, INSTALLATION_QUIZ_OPTIONS, EXTRA_PRIORITY_QUIZ_OPTIONS] as const;

/** These retained URL choices express intent, not verified product benefits. */
export function getExtraPriorityNotice(extra: QuizExtraPriority | ''): string {
  if (extra === 'privacy') return 'Privacy is not assessed, so this preference does not change the order. Check each product\'s data collection, account and cloud requirements before buying.';
  if (extra === 'local-control') return 'Offline operation is not verified, so this preference does not change the order. Check which functions work without internet and which hub or controller is required.';
  if (extra === 'ease-of-use') return 'Ease of use is not assessed, so this preference does not change the order. Review the model-specific installation checks and manufacturer instructions.';
  return '';
}

export interface QuizState {
  goal: QuizGoal | '';
  ecosystem: QuizEcosystem | '';
  budget: QuizBudget | '';
  installation: QuizInstallation | '';
  extra: QuizExtraPriority | '';
}

export interface QuizProduct extends CommerceProduct, FeatureEvidenceState {
  slug: string;
  cameraFit?:string;
  cameraPeers?:string[];
  model?: string;
  retailerOffer?: import('./local-offers.ts').Offer;
  installation?: unknown;
  category: string;
  catalogActive?: boolean;
  price?: number;
  ownerRating?: number;
  ownerRatingCount?: number;
  alexaCompatible?: boolean;
  googleHomeCompatible?: boolean;
  appleHomeKit?: boolean;
  matter?: boolean;
  zigbee?: boolean;
  [key: string]: unknown;
}

export interface QuizRecommendationResult<T extends QuizProduct = QuizProduct> {
  recommendations: T[];
  pending: T[];
  excluded: T[];
  relaxedFilters: Array<'budget' | 'installation' | 'ecosystem'>;
  ecosystemEvidenceUnavailable: boolean;
  limitedCatalog: boolean;
}

const stateValues = {
  goal: new Set(GOAL_QUIZ_OPTIONS.map((option) => option.id)),
  ecosystem: new Set(ECOSYSTEM_QUIZ_OPTIONS.map((option) => option.id)),
  budget: new Set(BUDGET_QUIZ_OPTIONS.map((option) => option.id)),
  installation: new Set(INSTALLATION_QUIZ_OPTIONS.map((option) => option.id)),
  extra: new Set(EXTRA_PRIORITY_QUIZ_OPTIONS.map((option) => option.id)),
};

export function createInitialQuizState(): QuizState {
  return { goal: '', ecosystem: '', budget: '', installation: '', extra: '' };
}

export function getQuizStepLabel(step: number): string {
  return ['Choose your goal', 'Pick your ecosystem', 'Set your budget', 'Choose your setup fit', 'Add an optional priority'][step - 1] ?? '';
}

export function isCompleteQuizState(state: QuizState): state is Required<QuizState> {
  return Boolean(state.goal && state.ecosystem && state.budget && state.installation && state.extra);
}

export function parseQuizState(input: URLSearchParams | string): QuizState {
  const params = typeof input === 'string' ? new URLSearchParams(input.startsWith('?') ? input.slice(1) : input) : input;
  const state = createInitialQuizState();
  for (const key of Object.keys(state) as Array<keyof QuizState>) {
    const value = params.get(key);
    if (value && (stateValues[key].has(value as never) || key==='budget' && readBudgetCode(value))) state[key] = value as never;
  }
  return state;
}

export function serializeQuizState(state: QuizState): string {
  const params = new URLSearchParams();
  for (const key of Object.keys(state) as Array<keyof QuizState>) {
    const value = state[key];
    if (value && (stateValues[key].has(value as never) || key==='budget' && readBudgetCode(value))) params.set(key, value);
  }
  return params.toString();
}

function scoreProduct(product: QuizProduct, extra: QuizExtraPriority | '' = '', now = new Date()): number {
  const commerce = getCommerceData(product, now);
  const rating = commerce.displayRating ?? 0;
  const count = commerce.displayRatingCount ?? 0;
  let score = rating * Math.log10(count + 1);
  // Subscription/radio/app flags do not establish privacy, offline operation or ease of use.
  if (extra === 'best-value' && commerce.displayPrice !== undefined && rating > 0) score += Math.min(4, (rating * 30) / commerce.displayPrice);
  return score;
}

function byScoreThenPriceAndSlug(extra: QuizExtraPriority | '', now: Date, space: string) {
  return (a: QuizProduct, b: QuizProduct): number => {
    const scoreDiff = scoreProduct(b, extra, now) - scoreProduct(a, extra, now);
    if (scoreDiff !== 0) return scoreDiff;
    const priceDiff = (getCommerceData(a, now).displayPrice ?? Number.MAX_SAFE_INTEGER) - (getCommerceData(b, now).displayPrice ?? Number.MAX_SAFE_INTEGER);
    if (priceDiff !== 0) return priceDiff;
    // On one table lamp, prefer a single control over the two-bulb bridge kit on a tie.
    if (space === 'lamp') {
      const kit = Number(lampFit(a) === 'hue') - Number(lampFit(b) === 'hue');
      if (kit) return kit;
    }
    return a.slug.localeCompare(b.slug);
  };
}

function matchesEcosystem(product: QuizProduct, ecosystem: QuizEcosystem): boolean {
  if (ecosystem === 'open') return true;
  if (documentedRole(product,ecosystem)) return true;
  if (ecosystem === 'alexa') return hasFeatureEvidence(product, 'alexaCompatible');
  if (ecosystem === 'google') return hasFeatureEvidence(product, 'googleHomeCompatible');
  if (ecosystem === 'apple') return hasFeatureEvidence(product, 'appleHomeKit');
  // A SmartThings hub role does not certify accessory fit; radios are not substitutes.
  return false;
}

export function getQuizCompatibilitySignals(product: QuizProduct) {
  return [['matter', 'Matter'], ['zigbee', 'Zigbee'], ['alexaCompatible', 'Alexa'], ['googleHomeCompatible', 'Google Home'], ['appleHomeKit', 'Apple Home'], ['thread', 'Thread role / integration'], ['smartthingsIntegration', 'SmartThings role / integration']]
    .map(([field, label]) => ({ label, value: getFeatureEvidenceLabel(product, field) }));
}

export function getQuizEcosystemNotice(state: QuizState, result: Pick<QuizRecommendationResult, 'ecosystemEvidenceUnavailable'>): string {
  if (!state.ecosystem || state.ecosystem === 'open') return '';
  if (!result.ecosystemEvidenceUnavailable) return '';
  const label = ECOSYSTEM_QUIZ_OPTIONS.find(option => option.id === state.ecosystem)?.heading;
  return `We could not verify a specific ${label} function for these candidates. Check the device and the exact command before choosing.`;
}

function budgetPrice(p: QuizProduct, now: Date) {
  const o = p.retailerOffer;
  if (o && o.slug === p.slug && o.brand && o.brand === p.brand && o.model && o.model === p.model &&
      o.currency === 'USD' && Number.isFinite(o.price) && o.price>0 && Date.parse(o.observedAt)<=+now && Date.parse(o.validUntil)>+now) return o.price;
  return getCommerceData(p,now).displayPrice;
}
function matchesBudget(product: QuizProduct, budget: QuizBudget, now: Date): boolean {
  const ceiling = readBudgetCode(budget);
  const price = budgetPrice(product,now);
  return budget==='open' || (ceiling!==undefined && price !== undefined && price <= ceiling);
}

function matchesGoalAndActive(product: QuizProduct, goal: QuizGoal): boolean {
  return product.catalogActive === true && Boolean(GOAL_QUIZ_OPTIONS.find((option) => option.id === goal)?.categories.includes(product.category));
}

export function fitGaps(p: QuizProduct, state: QuizState, now = new Date()) {
  const missing: string[] = [];
  const conflicts: string[] = [];
  if (state.ecosystem && !matchesEcosystem(p,state.ecosystem)) missing.push('ecosystem function');
  if (!getInstallationEvidence(p,now)) missing.push('setup evidence');
  else if (state.installation && !matchesInstallationPreference(p,state.installation,now)) conflicts.push('more installation work');
  if (state.budget && !matchesBudget(p,state.budget,now)) {
    if (budgetPrice(p,now) === undefined) missing.push('current price');
    else conflicts.push('above budget');
  }
  return {missing, conflicts};
}

export function selectRecommendationResult<T extends QuizProduct>(state: QuizState, products: T[], limit = 4, now = new Date(), space = ''): QuizRecommendationResult<T> {
  const result: QuizRecommendationResult<T> = { recommendations: [], pending: [], excluded: [], relaxedFilters: [], limitedCatalog: false, ecosystemEvidenceUnavailable: false };
  if (!isCompleteQuizState(state)) return result;
  const pool = products.filter(p => matchesGoalAndActive(p,state.goal as QuizGoal) &&
    (space!=='rental' || matchesQuizSpace(p,state.goal,space,now)));
  const ecosystem = state.ecosystem as QuizEcosystem;
  result.ecosystemEvidenceUnavailable = ecosystem !== 'open' && !pool.some(p => matchesEcosystem(p,ecosystem));
  const order = byScoreThenPriceAndSlug(state.extra,now,space);
  pool.sort((a,b) => Number(matchesEcosystem(b,ecosystem)) - Number(matchesEcosystem(a,ecosystem))
    || (state.goal === 'entertainment' ? Number(a.category === 'smart-lighting') - Number(b.category === 'smart-lighting') : 0)
    || order(a,b));
  for (const p of pool) {
    const gap = fitGaps(p,state,now);
    if (gap.conflicts.length) result.excluded.push(p);
    else if (gap.missing.length) result.pending.push(p);
    else result.recommendations.push(p);
  }
  result.limitedCatalog = result.recommendations.length < 2;
  result.recommendations = result.recommendations.slice(0,Math.min(4,Math.max(1,Math.floor(limit || 4))));
  return result;
}

export function selectRecommendations<T extends QuizProduct>(state: Required<QuizState> | QuizState, products: T[], limit = 4, now = new Date()): T[] {
  return selectRecommendationResult(state, products, limit, now).recommendations;
}

export function getRecommendationReasons(product: QuizProduct, state: Required<QuizState> | QuizState, result?: Pick<QuizRecommendationResult, 'relaxedFilters'>, now = new Date()): string[] {
  if (!state.goal || !state.ecosystem || !state.budget || !state.installation || !state.extra) return [];
  const relaxed = new Set(result?.relaxedFilters ?? []);
  const commerce = getCommerceData(product, now);
  const reasons = ['Matches your selected goal category.'];
  if (state.ecosystem !== 'open') {
    reasons.push(matchesEcosystem(product, state.ecosystem)
      ? 'Selected ecosystem: evidence-backed signal; check the exact supported function, model and setup conditions.'
      : 'Selected ecosystem compatibility is not verified for this product.');
  }
  if (relaxed.has('ecosystem')) reasons.push('Ecosystem preference was relaxed to keep enough goal-category matches.');
  if (!relaxed.has('budget') && state.budget !== 'open' && matchesBudget(product, state.budget, now)) reasons.push('The listed item fits your price limit. Check the final price and any required accessories separately.');
  if (state.budget !== 'open' && budgetPrice(product,now) === undefined) reasons.push('Current price unavailable; budget match is not verified. Check price on Amazon.');
  if (relaxed.has('budget')) reasons.push('Budget preference was relaxed to keep enough goal-category matches.');
  const installation = getInstallationEvidence(product, now);
  if (installation) {
    reasons.push(`FlowHome setup assessment: ${INSTALLATION_LABELS[installation.assessment]}.`);
    reasons.push(...installation.requirements);
    if (!matchesInstallationPreference(product, state.installation, now)) reasons.push('This setup exceeds your selected preference; review it before buying.');
  } else reasons.push('Installation requirements are not yet verified for this catalog model.');
  if (relaxed.has('installation')) reasons.push('Setup preference was widened to include other goal-category candidates.');
  if (state.extra === 'best-value') reasons.push(commerce.displayPrice !== undefined && commerce.isRatingFresh
    ? 'Current authorized price and owner rating support the value ranking.'
    : 'Value ranking is not verified without current authorized prices and ratings; category fit is used instead.');
  return reasons;
}

export function isMatterFriendly(product: QuizProduct): boolean {
  return hasFeatureEvidence(product, 'matter');
}

// ---------------------------------------------------------------------------
// Block 9 ? Verified compatibility integration (flag-gated, optional)
// ---------------------------------------------------------------------------

/**
 * Selects recommendations from a verified compatibility graph when the flag is
 * on. Products are pre-processed with `applyVerifiedCompatibility`: claims
 * with no verified backing degrade their catalog booleans to `undefined`
 * (Unknown), so the quiz never surfaces an unverified claim as fact. When the
 * environment is missing or `enabled === false`, this is inert and delegates
 * to the existing `selectRecommendationResult` (legacy behavior preserved).
 */
export function selectVerifiedRecommendationResult<T extends QuizProduct>(
  state: Required<QuizState> | QuizState,
  products: T[],
  env?: CompatibilityEnvironment,
  limit = 4,
): QuizRecommendationResult<T> {
  if (!env || !env.enabled || !env.graph) {
    return selectRecommendationResult(state, products, limit);
  }
  const verifiedProducts = prepareQuizCatalog(products, env);
  return selectRecommendationResult(state, verifiedProducts, limit);
}

/** Applies the exact quiz-surface compatibility ledger location before client ranking. */
export function prepareQuizCatalog<T extends QuizProduct>(products: T[], env?: CompatibilityEnvironment): T[] {
  if (!env || !env.enabled || !env.graph) return products;
  return products.map((product) => {
    const slug = typeof product.slug === 'string' ? product.slug : '';
    if (!slug) return product;
    return applyVerifiedCompatibility(product, slug, forCompatibilitySurface(env, 'quiz', slug)) as T;
  });
}

/** Convenience wrapper returning only the recommendation list (verified path). */
export function selectVerifiedRecommendations<T extends QuizProduct>(
  state: Required<QuizState> | QuizState,
  products: T[],
  env?: CompatibilityEnvironment,
  limit = 4,
): T[] {
  return selectVerifiedRecommendationResult(state, products, env, limit).recommendations;
}

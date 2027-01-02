import { hasAnalyticsConsent, shouldReloadOptionalAnalytics } from './consent';
import { ANALYTICS_EVENT_FIELDS } from './analytics-fields.js';
import { isSwitchBotDestination } from './cj-switchbot-link';

const OPTIONAL_SCRIPT_SELECTOR = '[data-flowhome-optional-analytics]';
const RUNTIME_LOADED_FLAG = '__flowhomeOptionalAnalyticsLoaded';
const RELOAD_PENDING_FLAG = '__flowhomeOptionalAnalyticsReloadPending';
const GTM_INITIALIZED_FLAG = '__flowhomeGtmInitialized';
const SESSION_ID_KEY = 'flowhome-analytics-session-id';
const ATTRIBUTION_KEY = 'flowhome-analytics-attribution-v1';
const MAX_SEEN_EVENTS = 200;
const MAX_VALUE_LENGTH = 120;

type AnalyticsWindow = Window & {
  dataLayer?: Array<Record<string, unknown> | IArguments>;
  [RUNTIME_LOADED_FLAG]?: boolean;
  [RELOAD_PENDING_FLAG]?: boolean;
  [GTM_INITIALIZED_FLAG]?: boolean;
};

const EVENT_FIELDS: Record<string, ReadonlySet<string>> = Object.fromEntries(
  Object.entries(ANALYTICS_EVENT_FIELDS).map(([event, fields]) => [event, new Set(fields)]),
);

const COMMON_FIELDS = new Set(['event_id', 'dedupe_key', 'campaign', 'experiment']);
const PII_OR_SECRET_PATTERN = /(?:\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b|\b(?:\+?\d[ .()-]?){7,}\d\b|\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b|\b(?:sk|pk|ghp|github_pat|AIza|xox[baprs])[_-][A-Za-z0-9_-]{12,}\b|\b(?:email|e-mail|phone|name|address|token|secret|password|authorization|bearer|session|cookie|referrer)\b|https?:\/\/|[?&](?:utm_|gclid|fbclid|msclkid))/i;
const URL_LIKE_PATTERN = /(?:\b[a-z][a-z0-9+.-]*:|\/\/[^\s/]+|\bwww\.|\b(?:[a-z0-9-]+\.)+[a-z]{2,}\b)/i;
const SAFE_TEXT_PATTERN = /^[A-Za-z0-9._:/ -]+$/;
const SAFE_PATHNAME_PATTERN = /^\/[A-Za-z0-9._~/-]*$/;
const SAFE_CAMPAIGN_PATTERN = /^[A-Za-z0-9_-]+$/;
const UTM_FIELDS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'] as const;
// GTM retains prior values: explicitly clear absent optional fields in the same event message.
const EVENT_FIELD_RESETS = Object.fromEntries(
  [...new Set([...Object.values(EVENT_FIELDS).flatMap((fields) => [...fields]), 'campaign', 'experiment', ...UTM_FIELDS])]
    .map((field) => [field, undefined]),
);
const seenEventKeys = new Set<string>();
const deferredEventKeys = new Set<string>();
let delegationInstalled = false;
let consentListenerInstalled = false;
let runtimeConfig = { gtmId: '', ga4Id: '', clarityId: '' };

function getSessionStorage() {
  try { return window.sessionStorage; } catch { return null; }
}

function cleanText(value: unknown, maxLength = MAX_VALUE_LENGTH) {
  if (typeof value !== 'string') return undefined;
  const clean = value.trim().slice(0, maxLength);
  let decoded = clean;
  try { decoded = decodeURIComponent(clean); } catch { return undefined; }
  return clean && SAFE_TEXT_PATTERN.test(clean) && !PII_OR_SECRET_PATTERN.test(clean) && !PII_OR_SECRET_PATTERN.test(decoded) && !URL_LIKE_PATTERN.test(clean) && !URL_LIKE_PATTERN.test(decoded) ? clean : undefined;
}

function sanitizePathname(value: unknown) {
  if (typeof value !== 'string' || value.length > 240 || value.includes('?') || value.includes('#') || !SAFE_PATHNAME_PATTERN.test(value)) return '/redacted';
  let decoded = value;
  try { decoded = decodeURIComponent(value); } catch { return '/redacted'; }
  if (decoded !== value || !SAFE_PATHNAME_PATTERN.test(decoded) || PII_OR_SECRET_PATTERN.test(decoded) || URL_LIKE_PATTERN.test(decoded)) return '/redacted';
  return value;
}

// Never convert free-form search or preference text into a comparison dimension.
const comparisonSlugs=new Set([
  'aeotec-smartthings-hub',
  'amazon-smart-thermostat',
  'aqara-hub-m2',
  'aqara-motion-sensor-p1',
  'arlo-essential-outdoor-camera',
  'august-wifi-smart-lock',
  'blink-outdoor-4',
  'echo-dot-5th-gen',
  'echo-show-8-3rd-gen',
  'ecobee-smart-thermostat-premium',
  'eufy-security-indoor-cam-c120',
  'google-nest-hub-2nd-gen',
  'govee-rgbic-led-strip-lights',
  'irobot-roomba-j7-plus',
  'levoit-core-300s-air-purifier',
  'meross-smart-garage-door-opener',
  'philips-hue-white-color-starter-kit',
  'ring-video-doorbell-wired',
  'roborock-q5-plus',
  'schlage-encode-smart-wifi-deadbolt',
  'switchbot-blind-tilt',
  'switchbot-hub-2',
  'tapo-c120-security-camera',
  'tp-link-kasa-smart-dimmer-hs220',
  'tp-link-kasa-smart-light-switch-hs200',
  'tp-link-kasa-smart-plug-mini',
  'wyze-bulb-color',
  'yale-assure-lock-2-wifi'
]);
function cleanValue(key: string, value: unknown) {
  if (key === 'setup_task') return typeof value === 'string' && /^(blinds|lighting|movie|cleaning|camera|voice|bedside|air|lock|doorbell)$/.test(value) ? value : undefined;
  if (key === 'discount') return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100 ? value : undefined;
  if (key === 'result_count' || key === 'assignment_bucket') return typeof value === 'number' && Number.isInteger(value) && value >= 0 && (key === 'assignment_bucket' ? value <= 9999 : value <= 100) ? value : undefined;
  if (key === 'estimated_savings') return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1_000_000 ? value : undefined;
  if (key === 'campaign' || key === 'experiment') return typeof value === 'string' && SAFE_CAMPAIGN_PATTERN.test(value) && !PII_OR_SECRET_PATTERN.test(value) ? value.slice(0, 80) : undefined;
  return cleanText(value);
}

function createId(prefix: string) {
  const uuid = globalThis.crypto?.randomUUID?.().replace(/-/g, '');
  return `${prefix}-${(uuid || `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 14)}`).slice(0, 32)}`;
}

function getSessionId() {
  const storage = getSessionStorage();
  const existing = storage?.getItem(SESSION_ID_KEY);
  if (existing && /^[a-z0-9-]{12,48}$/i.test(existing)) return existing;
  const sessionId = createId('fh');
  try { storage?.setItem(SESSION_ID_KEY, sessionId); } catch { /* Memory-only ID is still consent-gated. */ }
  return sessionId;
}

/** Returns the consent-gated, non-PII session identifier used for assignment. */
export function getAnalyticsClientId() {
  return typeof window !== 'undefined' && hasAnalyticsConsent() ? getSessionId() : undefined;
}

function normalizeAttribution(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const source = value as Record<string, unknown>;
  if (Object.keys(source).some((key) => !UTM_FIELDS.includes(key as typeof UTM_FIELDS[number]))) return null;
  const attribution: Record<string, string> = {};
  for (const field of UTM_FIELDS) {
    if (!(field in source)) continue;
    const raw = source[field];
    if (typeof raw !== 'string') return null;
    const normalized = raw.trim().toLowerCase().slice(0, 80);
    if (!normalized || !/^[a-z0-9._-]+$/.test(normalized) || PII_OR_SECRET_PATTERN.test(normalized)) return null;
    attribution[field] = normalized;
  }
  return attribution;
}

function clearStoredAttribution(storage: Storage) {
  try { storage.removeItem(ATTRIBUTION_KEY); } catch { /* Storage can be unavailable. */ }
}

export function captureAttribution(location: Pick<Location, 'search'> = window.location, storage = getSessionStorage()) {
  if (!hasAnalyticsConsent() || !storage) return {};
  try {
    const existing = storage.getItem(ATTRIBUTION_KEY);
    if (existing) {
      let trusted: Record<string, string> | null = null;
      try { trusted = normalizeAttribution(JSON.parse(existing)); } catch { /* Malformed storage is discarded below. */ }
      if (trusted) return trusted;
      clearStoredAttribution(storage);
    }
    const query = new URLSearchParams(location.search);
    const attribution = normalizeAttribution(Object.fromEntries(UTM_FIELDS.flatMap((field) => {
      const raw = query.get(field);
      return raw === null ? [] : [[field, raw]];
    }))) || {};
    storage.setItem(ATTRIBUTION_KEY, JSON.stringify(attribution));
    return attribution;
  } catch {
    clearStoredAttribution(storage);
    return {};
  }
}

export function clearAnalyticsSession() {
  const storage = getSessionStorage();
  try { storage?.removeItem(SESSION_ID_KEY); storage?.removeItem(ATTRIBUTION_KEY); } catch { /* Storage can be unavailable. */ }
  seenEventKeys.clear();
  deferredEventKeys.clear();
}

export function sanitizeEvent(name: string, parameters: Record<string, unknown> = {}) {
  if (name==='fit_decision' && (typeof parameters?.cta_position!=='string' ||
    (parameters.product_slug!==undefined && parameters.product_slug!=='meross-smart-garage-door-opener' && parameters.product_slug!=='switchbot-blind-tilt') ||
    !/^(?:floor_(?:mop|vacuum)|blind_(?:nearby|remote|owned)|motor_(?:direct|accessory|confirmed|unclear|clear)|quiz_saved_setup)$/.test(parameters.cta_position))) return null;
  const allowed = Object.prototype.hasOwnProperty.call(EVENT_FIELDS, name) ? EVENT_FIELDS[name] : undefined;
  if (!allowed || !parameters || typeof parameters !== 'object') return null;
  const output: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(parameters)) {
    if (!allowed.has(key) && !COMMON_FIELDS.has(key)) return null;
    if (value === undefined || value === '') continue;
    if(name==='compare_open' && (key==='product_slug'||key==='second_slug')
      && (typeof value!=='string'||!comparisonSlugs.has(value)))return null;
    if(key==='need_key' && (typeof value!=='string'||!/^(browse|porch|lighting|floors|blinds|entry|climate)$/.test(value)))return null;
    if(key==='second_slug' && (!parameters.product_slug||parameters.product_slug===value))return null;
    const clean = cleanValue(key, value);
    if (clean === undefined) return null;
    output[key] = clean;
  }
  return output;
}

function deviceClass() {
  const width = window.innerWidth || document.documentElement.clientWidth || 0;
  return width < 768 ? 'mobile' : width < 1024 ? 'tablet' : 'desktop';
}

function pageContext() {
  const body = document.body;
  const pathname = sanitizePathname(window.location.pathname);
  return {
    consent_state: 'accepted',
    session_id: getSessionId(),
    pathname,
    // The canonical origin is fixed; never forward location.href, document.title or referrer.
    page_location: `https://flowhome.dev${pathname}`,
    page_referrer: '',
    page_title: 'FlowHome',
    device_class: deviceClass(),
    market: cleanText(body.dataset.market || 'us', 24) || 'us',
    ...captureAttribution(),
  };
}

function rememberEvent(key: string) {
  if (seenEventKeys.has(key)) return false;
  seenEventKeys.add(key);
  if (seenEventKeys.size > MAX_SEEN_EVENTS) seenEventKeys.delete(seenEventKeys.values().next().value as string);
  return true;
}

function pushEvent(name: string, clean: Record<string, string | number>, eventId: string, dedupeKey: string) {
  if (!hasAnalyticsConsent()) return false;
  const dataLayer = (window as AnalyticsWindow).dataLayer;
  if (!dataLayer || typeof dataLayer.push !== 'function') return false;
  const seenKey = `${name}:${dedupeKey}`;
  if (deferredEventKeys.has(seenKey) || !rememberEvent(seenKey)) return false;
  try {
    dataLayer.push({ ...EVENT_FIELD_RESETS, event: name, ...clean, event_id: eventId, ...pageContext() });
    return true;
  } catch {
    seenEventKeys.delete(seenKey);
    return false;
  }
}

export type EventQueueResult = { status: 'queued'; eventId: string } | { status: 'not_queued' };

/** `queued` confirms only the local dataLayer enqueue, never provider delivery. */
export function queueEvent(name: string, parameters: Record<string, unknown> = {}): EventQueueResult {
  if (typeof window === 'undefined' || !hasAnalyticsConsent()) return { status: 'not_queued' };
  const clean = sanitizeEvent(name, parameters);
  if (!clean) return { status: 'not_queued' };
  const eventId = typeof clean.event_id === 'string' ? clean.event_id : createId('evt');
  const dedupeKey = typeof clean.dedupe_key === 'string' ? clean.dedupe_key : eventId;
  delete clean.dedupe_key;
  return pushEvent(name, clean, eventId, dedupeKey) ? { status: 'queued', eventId } : { status: 'not_queued' };
}

/** Synchronous, best-effort adapter for interactions that do not navigate. */
export function trackEvent(name: string, parameters: Record<string, unknown> = {}) {
  return queueEvent(name, parameters).status === 'queued';
}

/** Defers outbound-event delivery so a slow analytics provider cannot delay navigation. */
export function trackOutboundEvent(name: string, parameters: Record<string, unknown> = {}) {
  if (typeof window === 'undefined' || !hasAnalyticsConsent()) return false;
  const clean = sanitizeEvent(name, parameters);
  if (!clean) return false;
  const eventId = typeof clean.event_id === 'string' ? clean.event_id : createId('evt');
  const dedupeKey = typeof clean.dedupe_key === 'string' ? clean.dedupe_key : eventId;
  delete clean.dedupe_key;
  const seenKey = `${name}:${dedupeKey}`;
  if (seenEventKeys.has(seenKey) || deferredEventKeys.has(seenKey)) return false;
  deferredEventKeys.add(seenKey);
  try {
    window.setTimeout(() => {
      deferredEventKeys.delete(seenKey);
      pushEvent(name, clean, eventId, dedupeKey);
    }, 0);
    return true;
  } catch {
    deferredEventKeys.delete(seenKey);
    return false;
  }
}

function injectScript(src: string, name: string) {
  if (document.querySelector(`${OPTIONAL_SCRIPT_SELECTOR}[data-service="${name}"]`)) return;
  const script = document.createElement('script');
  script.async = true;
  script.src = src;
  script.dataset.flowhomeOptionalAnalytics = '';
  script.dataset.service = name;
  document.head.appendChild(script);
}

// Google commands use the documented arguments-object protocol, not event objects.
function pushGoogleCommand(..._args: unknown[]) {
  // eslint-disable-next-line prefer-rest-params -- Google's command queue requires an arguments object.
  (window as AnalyticsWindow).dataLayer?.push(arguments);
}

function setGoogleOptOut(disabled: boolean) {
  if (runtimeConfig.ga4Id) Reflect.set(window, `ga-disable-${runtimeConfig.ga4Id}`, disabled);
}

function loadOptionalAnalytics() {
  if (!hasAnalyticsConsent()) return;
  const analyticsWindow = window as AnalyticsWindow;
  if (analyticsWindow[RELOAD_PENDING_FLAG]) return;
  const { gtmId, clarityId } = runtimeConfig;
  setGoogleOptOut(false);
  let runtimeLoaded = false;
  if (gtmId && !analyticsWindow[GTM_INITIALIZED_FLAG]) {
    analyticsWindow.dataLayer = analyticsWindow.dataLayer || [];
    try {
      // Ordered before GTM, and only after explicit consent (no denied cookieless pings).
      pushGoogleCommand('consent', 'default', {
        analytics_storage: 'granted', ad_storage: 'denied',
        ad_user_data: 'denied', ad_personalization: 'denied',
      });
      analyticsWindow.dataLayer.push({
        ...pageContext(), send_page_view: false,
        allow_google_signals: false, allow_ad_personalization_signals: false,
      });
      analyticsWindow.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
      injectScript(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(gtmId)}`, 'gtm');
      analyticsWindow[GTM_INITIALIZED_FLAG] = true;
      runtimeLoaded = true;
      trackEvent('page_view', { page_type: document.body.dataset.pageType || 'page', dedupe_key: 'initial-page-view' });
    } catch { /* Optional provider setup must not break page behavior. */ }
  }
  if (clarityId) {
    injectScript(`https://www.clarity.ms/tag/${encodeURIComponent(clarityId)}`, 'clarity');
    runtimeLoaded = true;
  }
  if (runtimeLoaded) analyticsWindow[RUNTIME_LOADED_FLAG] = true;
}

function stopOptionalAnalytics() {
  const analyticsWindow = window as AnalyticsWindow;
  // Stop the reviewed Google destination synchronously, before cleanup or unload callbacks.
  setGoogleOptOut(true);
  const shouldReload = shouldReloadOptionalAnalytics(Boolean(analyticsWindow[RUNTIME_LOADED_FLAG]), Boolean(analyticsWindow[RELOAD_PENDING_FLAG]));
  clearAnalyticsSession();
  document.querySelectorAll(OPTIONAL_SCRIPT_SELECTOR).forEach((script) => script.remove());
  delete analyticsWindow.dataLayer;
  if (!shouldReload) return;
  analyticsWindow[RELOAD_PENDING_FLAG] = true;
  window.location.reload();
}

// Fixed buckets only. Never transmit a retailer URL, cart contents or room settings.
function retailerPosition(element: HTMLElement) {
  const seller = element.dataset.shop === 'switchbot' ? 'switchbot' : 'retailer';
  const area = element.hasAttribute('data-room-spec') ? 'fit'
    : element.closest?.('[data-viewer-store]') ? 'viewer'
    : element.closest?.('[data-extra]') ? 'addon'
    : element.closest?.('[data-studio-item]') ? 'studio'
    : element.closest?.('#store-choices') ? 'profile'
    : element.closest?.('[data-catalog-item]') ? 'catalog'
    : element.closest?.('[data-compare-picker]') ? 'comparison'
    : element.closest?.('[data-search-extra], #search-results') ? 'search'
    : window.location.pathname.startsWith('/quiz/') ? 'quiz'
    : window.location.pathname.startsWith('/cart/') ? 'plan'
    : window.location.pathname.startsWith('/deals/') ? 'deals' : 'editorial';
  return seller + '_' + area;
}

// Classify the link locally. Do not copy URLs, PIDs or SIDs into the data layer.
function retailerEvent(element: HTMLElement) {
  if (element.dataset.shop === 'switchbot' && element.tagName === 'A') {
    try {
      const href = (element as HTMLAnchorElement).href;
      const source = new URL(href).searchParams.get('url');
      if (isSwitchBotDestination(element.dataset.productSlug || '', source, href, true)) return 'cj_click';
    } catch { /* An invalid destination cannot count as an affiliate exit. */ }
  }
  return 'retailer_click';
}

function pageParameters(element: HTMLElement) {
  const body = document.body;
  const parameters: Record<string, unknown> = {
    page_type: body.dataset.pageType || 'page',
    cta_position: element.dataset.fhTrack === 'retailer_click' ? retailerPosition(element) : element.dataset.ctaPosition || 'content',
  };
  if (element.dataset.fhTrack === 'retailer_click') {
    const mode = element.closest<HTMLElement>('#studio')?.dataset.mode;
    if (mode) parameters.setup_task = mode;
  }
  if(element.dataset.fhTrack==='compare_open'){
    if(element.dataset.secondSlug) parameters.second_slug=element.dataset.secondSlug;
    if(element.dataset.needKey) parameters.need_key=element.dataset.needKey;
  }
  if (element.dataset.discount?.trim()) parameters.discount = Number(element.dataset.discount);
  if (element.dataset.productSlug) parameters.product_slug = element.dataset.productSlug;
  if (element.dataset.category) parameters.category = element.dataset.category;
  if (element.dataset.campaign) parameters.campaign = element.dataset.campaign;
  if (element.dataset.experiment) parameters.experiment = element.dataset.experiment;
  return parameters;
}

function setupEventDelegation() {
  if (delegationInstalled) return;
  delegationInstalled = true;
  document.addEventListener('click', (event) => {
    const target = event.target as Element | null;
    const element = target?.closest<HTMLElement>('[data-fh-amazon-cta], [data-fh-track]');
    if (!element) return;
    const eventName = element.hasAttribute('data-fh-amazon-cta') ? 'affiliate_click' : element.dataset.fhTrack;
    // Saving is measured from the cart's confirmed transition, never a toggle click.
    if (eventName === 'list_add') return;
    // An unavailable or held merchant action is not a referral. Never
    // intercept navigation, and leave all consent checks in trackOutboundEvent.
    if (eventName === 'affiliate_click' || eventName === 'retailer_click') {
      if (event.defaultPrevented || element.matches?.(':not(a[href]), a[href=""]') ||
        element.closest?.('[hidden], [inert], [data-fit-held], [aria-disabled="true"]')) return;
    }
    if (eventName) {
      const parameters = { ...pageParameters(element), dedupe_key: element.dataset.fhDedupeKey || undefined };
      if (eventName === 'retailer_click') trackOutboundEvent(retailerEvent(element), parameters);
      else if (element.hasAttribute('data-fh-amazon-cta')) trackOutboundEvent(eventName, parameters);
      else trackEvent(eventName, parameters);
    }
  });
  document.addEventListener('flowhome:list-added', (event) => {
    const detail = (event as CustomEvent).detail;
    if (!detail || typeof detail !== 'object') return;
    trackEvent('list_add', { ...detail, page_type: document.body.dataset.pageType || 'page' });
  });
}

export function setupAnalytics({ gtmId = '', ga4Id = '', clarityId = '' } = {}) {
  if (typeof window === 'undefined') return;
  if (gtmId && (!/^G-[A-Z0-9]{10}$/.test(ga4Id) || /^G-X+$/.test(ga4Id))) throw new Error('Analytics requires the reviewed GA4 destination');
  runtimeConfig = { gtmId, ga4Id, clarityId };
  if (!hasAnalyticsConsent()) setGoogleOptOut(true);
  loadOptionalAnalytics();
  if (!consentListenerInstalled) {
    consentListenerInstalled = true;
    window.addEventListener('flowhome:consent-change', () => {
      if (hasAnalyticsConsent()) {
        if ((window as AnalyticsWindow)[RELOAD_PENDING_FLAG]) return;
        captureAttribution();
        loadOptionalAnalytics();
      } else stopOptionalAnalytics();
    });
  }
  if (hasAnalyticsConsent()) captureAttribution();
  setupEventDelegation();
}

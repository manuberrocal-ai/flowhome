import { createHash } from 'node:crypto';
import { switchBotCatalog } from './switchbot-cj.mjs';
import { scoreSignals, TREND_WEIGHTS } from './daily-scoring.mjs';
import { salesScore } from './v8-commercial.mjs';

export const digest = value => createHash('sha256').update(typeof value === 'string' ? value : JSON.stringify(value)).digest('hex');
const stamp = value => typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(value) && Number.isFinite(Date.parse(value)) ? Date.parse(value) : NaN;
const number = value => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const fraction = value => number(value) && value <= 1;
const text = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 240 && !/[<>]/.test(value) && ![...value].some(c => c.charCodeAt(0) < 32);
const norm = value => String(value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
export const productKey = (brand, model) => `US:${norm(brand)}:${norm(model)}`;
export function httpsURL(value, hosts) {
  try { const u = new URL(value); return u.protocol === 'https:' && !u.username && !u.password && !u.port && hosts.includes(u.hostname) && !/(^|\.)amazon\./i.test(u.hostname); } catch { return false; }
}
export function fresh(row, now, maxHours = 24) {
  const observed = stamp(row?.observedAt), until = stamp(row?.validUntil), time = +new Date(now);
  return observed <= time && time < Math.min(until, observed + maxHours * 3600000);
}
export function validateCycleConfig(config) {
  if (config?.schemaVersion !== 1 || !number(config.intervalHours) || config.intervalHours < 1 || config.intervalHours > 168
    || !number(config.maxOfferHours) || config.maxOfferHours <= 0 || config.maxOfferHours > 24
    || !number(config.minCommissionUSD) || !number(config.minExpectedNetPer100ClicksUSD)
    || !Number.isInteger(config.minObservedClicks) || config.minObservedClicks < 1 || !fraction(config.minEditorialConfidence)
    || !Array.isArray(config.sources) || !Array.isArray(config.commercialSources) || !Array.isArray(config.approvedProducts)) throw Error('invalid_cycle_config');
  if (!Number.isInteger(config.maxFeedBytes) || config.maxFeedBytes < 1 || !Number.isInteger(config.timeoutMs) || config.timeoutMs < 1
      || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(config.runTime) || !text(config.timezone)) throw Error('invalid_schedule_or_limits');
  new Intl.DateTimeFormat('en-US',{timeZone:config.timezone});
  if (new Set([...config.sources, ...config.commercialSources].map(s => s.id)).size !== config.sources.length + config.commercialSources.length) throw Error('duplicate_source');
  return config;
}

/** Provider content cannot grant its own publication rights or editorial approval. */
export function ingestEnvelope(envelope, config, now) {
  const source = config.commercialSources.find(s => s.id === envelope?.sourceId);
  if (envelope?.schemaVersion !== 1 || !source || !source.rightsEvidence || stamp(source.validUntil) <= +new Date(now)
    || !Number.isFinite(stamp(source.validUntil)) || !Array.isArray(source.hosts) || !Array.isArray(source.scopes)) throw Error('untrusted_or_expired_source');
  const result = { offers: [], performance: [], demand: [], rejected: [] };
  for (const kind of ['offers', 'performance', 'demand']) {
    if (!Array.isArray(envelope[kind] ?? [])) throw Error('invalid_envelope_rows');
    for (const row of envelope[kind] ?? []) {
      if (!row || !source.scopes.includes(kind) || row.market !== 'US' || !text(row.store) || !text(row.sku)
        || !text(row.brand) || !text(row.model) || !httpsURL(row.sourceUrl, source.hosts)) { result.rejected.push({ kind, reason: 'identity_or_source' }); continue; }
      const common = { sourceId: source.id, key: productKey(row.brand, row.model), store: row.store, sku: row.sku,
        brand: row.brand, model: row.model, market: 'US', sourceUrl: row.sourceUrl };
      if (kind === 'offers') {
        if (!number(row.price) || row.price <= 0 || row.currency !== 'USD' || !['in-stock', 'out-of-stock'].includes(row.availability)
          || !fresh(row, now, config.maxOfferHours) || !httpsURL(row.url, source.hosts)) { result.rejected.push({ kind, reason: 'invalid_or_expired_offer' }); continue; }
        const commission = source.scopes.includes('commission') && fraction(row.commissionRate) && httpsURL(row.commissionSource, source.hosts)
          && stamp(row.commissionValidUntil) > +new Date(now);
        result.offers.push({ ...common, ...(source.scopes.includes('promotions') && row.promotion === true ? { promotion: true } : {}), price: row.price, currency: 'USD', availability: row.availability, url: row.url,
          observedAt: row.observedAt, validUntil: new Date(Math.min(stamp(row.validUntil), stamp(source.validUntil), stamp(row.observedAt) + config.maxOfferHours * 3600000)).toISOString(),
          commissionRate: commission ? row.commissionRate : null, commissionSource: commission ? row.commissionSource : null,
          commissionValidUntil: commission ? row.commissionValidUntil : null });
      } else {
        const start = stamp(row.periodStart), end = stamp(row.periodEnd);
        if (!(start < end && end <= +new Date(now)) || +new Date(now) - end > 90 * 86400000 || !text(row.periodId)) { result.rejected.push({ kind, reason: 'invalid_period' }); continue; }
        const period = { ...common, periodId: row.periodId, periodStart: row.periodStart, periodEnd: row.periodEnd, days: (end - start) / 86400000 };
        if (kind === 'performance') {
          if (row.attribution !== 'product-store' || !Number.isInteger(row.clicks) || row.clicks < 0
            || !['purchases', 'returns'].every(k => row[k] === null || (Number.isInteger(row[k]) && row[k] >= 0))
            || (row.purchases !== null && row.purchases > row.clicks) || (row.returns !== null && (row.purchases === null || row.returns > row.purchases))
            || !['earnedCommissionUSD', 'costsUSD'].every(k => row[k] === null || number(row[k]))) { result.rejected.push({ kind, reason: 'unattributed_or_invalid_performance' }); continue; }
          result.performance.push({ ...period, clicks: row.clicks, purchases: row.purchases, returns: row.returns,
            earnedCommissionUSD: row.earnedCommissionUSD, costsUSD: row.costsUSD });
        } else {
          if (!text(row.metric) || !number(row.value)) { result.rejected.push({ kind, reason: 'invalid_demand' }); continue; }
          result.demand.push({ ...period, metric: row.metric, value: row.value });
        }
      }
    }
  }
  return result;
}

/** One observation per identity/period. Re-imports replace, never accumulate sales. */
export function mergeEvidence(previous, incoming) {
  const merged = {};
  for (const kind of ['offers', 'performance', 'demand']) {
    const key = r => [r.sourceId, r.store, r.sku, r.key, kind === 'offers' ? r.observedAt : `${r.periodStart}:${r.periodEnd}:${r.metric ?? ''}`].join('|');
    const map = new Map((previous[kind] ?? []).map(r => [key(r), r]));
    for (const row of incoming[kind] ?? []) {
      const prior = map.get(key(row));
      if (prior && digest(prior) !== digest(row)) throw Error('conflicting_evidence_same_identity_and_time');
      map.set(key(row), row);
    }
    merged[kind] = [...map.values()].sort((a, b) => String(b.observedAt ?? b.periodEnd).localeCompare(String(a.observedAt ?? a.periodEnd))).slice(0, 5000);
  }
  return merged;
}

function comparable(rows, identity) {
  const selected = rows.filter(r => r.key === identity.key && r.store === identity.store && r.sku === identity.sku).sort((a, b) => stamp(b.periodEnd)-stamp(a.periodEnd));
  const current = selected[0];
  const prior = current && selected.find(r => stamp(r.periodEnd)===stamp(current.periodStart) && r.days === current.days && r.sourceId === current.sourceId && r.metric === current.metric);
  return { current: current ?? null, prior: prior ?? null };
}

// Daily settlements from the same source may be combined, never overlapping windows.
function rollingPerformance(rows, offer) {
  const info = comparable(rows,offer);
  const latest = info.current;
  if (latest?.days !== 1) return info;
  const byEnd = new Map(rows.filter(r=>r.sourceId===latest.sourceId && r.store===offer.store &&
    r.sku===offer.sku && r.key===offer.key && r.days===1).map(r=>[stamp(r.periodEnd),r]));
  const window = (end,limit) => {
    const days=[];
    while (days.length<limit && byEnd.has(end)) {
      const day=byEnd.get(end); days.push(day); end=stamp(day.periodStart);
    }
    if (!days.length) return null;
    if (days.length===1) return days[0];
    const result={...days[0],periodId:'rolling-'+days.length,days:days.length,periodStart:days.at(-1).periodStart};
    for(const k of ['clicks','purchases','returns','costsUSD','earnedCommissionUSD']) {
      result[k]=days.every(d=>number(d[k]))?days.reduce((n,d)=>n+d[k],0):null;
    }
    return result;
  };
  const current=window(stamp(latest.periodEnd),30);
  const prior=window(stamp(current.periodStart),current.days);
  return {current, prior:prior?.days===current.days ? prior : null};
}

export function evaluateCatalog(state, config, now = new Date()) {
  const cj=switchBotCatalog(state,config.switchBotCJ,new Date(now));
  config={...config,approvedProducts:[...config.approvedProducts,...cj.products],
    commercialSources:[...config.commercialSources.filter(s=>s.id!=='switchbot-cj-us'),...cj.sources]};
  const time = +new Date(now), evaluations = [], offers = [...(state.offers??[]).filter(o=>o.sourceId!=='switchbot-cj-us'),...cj.offers];
  const approvedCounts = new Map(), slugCounts = new Map(), storeCounts = new Map(), variantCounts=new Map();
  const count = (map, key) => map.set(key, (map.get(key) ?? 0) + 1);
  for (const p of config.approvedProducts) {
    count(approvedCounts, productKey(p.brand, p.model)); count(slugCounts, p.slug);
    for (const [store, item] of Object.entries(p.stores ?? {})) {
      count(storeCounts, `${store}:${item.sku}`);
      if (item.variantId) count(variantCounts, `${store}:${item.variantId}`);
    }
  }
  for (const p of config.approvedProducts) {
    const key = productKey(p.brand, p.model), reasons = [], assumptions = [];
    if (approvedCounts.get(key) !== 1 || slugCounts.get(p.slug) !== 1
      || (state.catalogIdentities?.[p.slug] && state.catalogIdentities[p.slug] !== key)
      || Object.entries(p.stores ?? {}).some(([store, item]) => storeCounts.get(`${store}:${item.sku}`) !== 1
        || (item.variantId && variantCounts.get(`${store}:${item.variantId}`)!==1))
      || !text(p.brand) || !text(p.model) || /[*,;/]|family/i.test(p.model) || !text(p.name) || !text(p.purpose) || !text(p.conditions) || !/^[a-z0-9-]+$/.test(p.slug ?? '')
      || !text(p.editorialEvidence) || !fraction(p.editorialConfidence) || p.editorialConfidence < config.minEditorialConfidence
      || !Number.isFinite(stamp(p.validUntil)) || stamp(p.validUntil) <= time || p.market !== 'US' || !['primary', 'accessory'].includes(p.role)) {
      evaluations.push({ key, state: 'review', reasons: ['ambiguous_or_expired_editorial_identity'] }); continue;
    }
    const matches = offers.filter(o => {
      const source = config.commercialSources.find(s => s.id === o.sourceId);
      const map = p.stores?.[o.store];
      if (source?.kind==='storefront-us' && (!o.storefront || source.store!==o.store || map?.sourceId!==source.id ||
        map.variantId!==o.variantId || map.handle!==o.handle || source.storeId!==o.storeId)) return false;
      return o.key === key && productKey(o.brand,o.model)===key && o.market==='US' && o.currency==='USD'
        && number(o.price) && o.price>0 && map?.sku === o.sku && map.url === o.url && source && source.scopes.includes('offers') && source.rightsEvidence
        && stamp(source.validUntil) > time && httpsURL(o.sourceUrl,source.hosts) && httpsURL(o.url, source.hosts);
    }).sort((a, b) => stamp(b.observedAt)-stamp(a.observedAt));
    // Newest observation wins per retailer, including out-of-stock. Never fall back to older stock.
    const perStore = [...new Map([...matches].reverse().map(o => [o.store, o])).values()];
    const available = perStore.filter(o => fresh(o, now, config.maxOfferHours) && o.availability === 'in-stock').sort((a, b) => a.price - b.price);
    const offer = available[0];
    if (!offer) { evaluations.push({ key, slug: p.slug, state: 'review', reasons: ['no_current_authorized_offer'] }); continue; }
    const source = config.commercialSources.find(s => s.id === offer.sourceId);
    const periodAllowed = (r,scope) => stamp(r.periodEnd)<=time && time-stamp(r.periodEnd)<=90*86400000 &&
      config.commercialSources.some(s=>s.id===r.sourceId && s.rightsEvidence && s.scopes.includes(scope)
        && stamp(s.validUntil)>time && httpsURL(r.sourceUrl,s.hosts));
    const validPerformance = (state.performance ?? []).filter(r=>periodAllowed(r,'performance'));
    const { current: performance, prior: priorPerformance } = rollingPerformance(validPerformance, offer);
    const { current: demand, prior: priorDemand } = comparable((state.demand ?? []).filter(r => periodAllowed(r,'demand')), offer);
    const choose = (name, observed) => {
      if (observed !== null && observed !== undefined) return observed;
      const value = config.hypotheses?.[name];
      if (number(value)) { assumptions.push(name); return value; }
      reasons.push(`missing_${name}`); return null;
    };
    const conversion = choose('purchaseProbability', performance?.clicks >= config.minObservedClicks && performance.purchases !== null ? performance.purchases / performance.clicks : null);
    const returns = choose('returnRate', performance?.purchases > 0 && performance.returns !== null ? performance.returns / performance.purchases : null);
    const cpc = choose('costPerClickUSD', performance?.clicks > 0 && performance.costsUSD !== null ? performance.costsUSD / performance.clicks : null);
    // Editorial cost is a separate reviewed planning input; period costs alone never imply it is zero.
    const editorial = choose('editorialCostUSD', number(p.editorialCostUSD) ? p.editorialCostUSD : null);
    const expectedClicks = choose('expectedClicks', performance?.clicks >= config.minObservedClicks ? performance.clicks : null);
    const terms=p.stores[offer.store];
    const sameTerms=!offer.storefront || (terms.commissionRate===offer.commissionRate && terms.commissionSource===offer.commissionSource && terms.commissionValidUntil===offer.commissionValidUntil);
    const rate = sameTerms && source.scopes.includes('commission') && httpsURL(offer.commissionSource,source.hosts) && stamp(offer.commissionValidUntil) > time && fraction(offer.commissionRate) ? offer.commissionRate : null;
    const gross = rate === null ? null : offer.price * rate;
    const netOrder = gross !== null && fraction(returns) ? gross * (1 - returns) : null;
    const expected = netOrder !== null && fraction(conversion) && cpc !== null && editorial !== null && expectedClicks > 0
      ? 100 * (netOrder * conversion - cpc - editorial / expectedClicks) : null;
    if (gross === null) reasons.push('missing_current_commission');
    if (gross !== null && gross < config.minCommissionUSD) reasons.push('insignificant_commission_usd');
    if (expected !== null && expected < config.minExpectedNetPer100ClicksUSD) reasons.push('insufficient_expected_net');
    if (assumptions.length && !config.allowHypothesisFeatured) reasons.push('planning_assumptions_not_approved_for_featured');
    const demandCurrent = demand && time-stamp(demand.periodEnd)<=14*86400000
      && ['US-search-clicks','US-search-impressions','product-views','qualified-clicks','product-orders'].includes(demand.metric);
    const growth = demandCurrent && priorDemand && priorDemand.value > 0 ? (demand.value - priorDemand.value) / priorDemand.value : null;
    const trend = scoreSignals({ ...(demand ? { demand: { value: Math.min(1, Math.log10(1 + demand.value) / 5), evidence: demand.sourceUrl } } : {}),
      ...(growth !== null ? { searchGrowth: { value: Math.min(1, Math.max(0, growth) / 2), evidence: demand.sourceUrl } } : {}),
      relevance: { value: p.editorialConfidence, evidence: p.editorialEvidence } }, TREND_WEIGHTS);
    // Paid commissions are already net of reported returns. Never subtract returns twice.
    const observedNetPer100ClicksUSD = performance?.clicks > 0 && number(performance.earnedCommissionUSD)
      && number(performance.costsUSD) && number(p.editorialCostUSD)
      ? 100*(performance.earnedCommissionUSD-performance.costsUSD-p.editorialCostUSD)/performance.clicks : null;
    if (observedNetPer100ClicksUSD !== null && observedNetPer100ClicksUSD < config.minExpectedNetPer100ClicksUSD) reasons.push('insufficient_observed_net');
    if (!performance || performance.clicks<config.minObservedClicks) reasons.push('insufficient_observed_clicks');
    if (observedNetPer100ClicksUSD === null) reasons.push('missing_settled_net');
    if (performance && (performance.days<1 || time-stamp(performance.periodEnd)>14*86400000)) reasons.push('performance_not_current');
    const kept = performance && number(performance.purchases) && number(performance.returns) ? performance.purchases-performance.returns : null;
    if (!(kept>0)) reasons.push('no_retained_order_evidence');
    // Traffic volume as well as per-click yield matters. Use the lower of terms-based
    // and settled net. Demand growth can tilt a decision by at most 20% either way.
    const dailyNetUSD = expected!==null && observedNetPer100ClicksUSD!==null && performance.days>=1
      ? Math.min(expected,observedNetPer100ClicksUSD)*performance.clicks/(100*performance.days) : null;
    const demandFactor=1+0.2*Math.max(-1,Math.min(1,growth??0));
    const signal=salesScore({kept,performance,gross,demandCurrent,demand,confidence:p.editorialConfidence,
      ageHours:(time-stamp(offer.observedAt))/3600000,available:true});
    const score = dailyNetUSD===null ? null : dailyNetUSD*p.editorialConfidence*demandFactor*(signal===null?1:.8+.2*signal/100);
    const featured = p.role === 'primary' && reasons.length === 0 && score>0 && Number.isFinite(score);
    evaluations.push({ key, slug: p.slug, state: featured ? 'featured' : p.role === 'accessory' ? 'complement' : 'listed', reasons, assumptions,
      dailyNetUSD, demandFactor, salesScore:signal, retainedOrdersPerDay:kept===null ? null : kept/performance.days,
      // Never fetch an Amazon URL. Only approved Amazon US data can supply this seller's SKU.
      ...(source.kind==='merchant-json'&&source.program==='amazon-us'&&offer.store==='Amazon US'&&
        p.stores[offer.store].sourceId===source.id&&/^B[A-Z0-9]{9}$/.test(offer.sku)&&rate!==null
        ? {affiliateAsin:offer.sku}:{}),
      commissionValidUntil: rate===null?null:offer.commissionValidUntil,
      grossCommissionUSD: gross, netCommissionPerOrderUSD: netOrder, expectedNetPer100ClicksUSD: expected, observedNetPer100ClicksUSD, score, trend, growth,
      performance, priorPerformance, demand, priorDemand,
      view: { slug: p.slug, name: p.name, brand: p.brand, model: p.model,
        category: typeof p.category === 'string' && /^[a-z][a-z0-9-]{1,60}$/.test(p.category) ? p.category : null,
        installation: ['plug-and-play', 'light-setup', 'advanced'].includes(p.installation) && text(p.installationEvidence) ? p.installation : null,
        ...(source.scopes.includes('promotions') && offer.promotion === true ? { promotion: true } : {}),
        store: offer.store, url: offer.url, price: offer.price, currency: 'USD',
        ...(offer.sourceId==='switchbot-cj-us' ? {pack:offer.pack,affiliate:true} : {}),
        observedAt: offer.observedAt, validUntil: new Date(Math.min(stamp(offer.validUntil), stamp(p.validUntil), stamp(source.validUntil))).toISOString(),
        sourceUrl: offer.sourceUrl, purpose: p.purpose, conditions: p.conditions, role: p.role, featured } });
  }
  evaluations.sort((a, b) => Number(b.state === 'featured') - Number(a.state === 'featured')
    || (b.score ?? -Infinity) - (a.score ?? -Infinity)
    || (b.retainedOrdersPerDay ?? 0) - (a.retainedOrdersPerDay ?? 0) || a.key.localeCompare(b.key));
  for (const entry of evaluations.filter(e=>e.state==='featured').slice(3)) {
    entry.state='listed'; entry.view.featured=false; entry.reasons.push('outside_daily_top_three');
  }
  return evaluations;
}

export function publicCatalog(state, config, now = new Date()) {
  return { schemaVersion: 1, generatedAt: new Date(now).toISOString(), products: evaluateCatalog(state, config, now).flatMap(e => e.view ? [e.view] : []).slice(0, 60) };
}

import { mkdir, open, readFile, readdir, unlink, lstat } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { writeLocal as atomic } from './lib/commerce-atomic.mjs';
import { amazonCuts, commercialBoard, metrics } from './lib/v8-commercial.mjs';
import { readProducts, readDeals } from './lib/content-utils.mjs';
import { nextRefresh, watchCommerce, commerceStatus, requestStop } from './lib/commerce-watch.mjs';
import { catalogCare, checkIdentities, lookupAccess, lookupIds } from './lib/catalog-care.mjs';
import { collectSources, loadSources, sourceReport } from './lib/catalog-sources.mjs';
import { digest, ingestEnvelope, mergeEvidence, evaluateCatalog, productKey } from './lib/commerce-cycle-core.mjs';
import { loadCommerceConfig } from './lib/commerce-config.mjs';
import { collectMarket, licensedStoreOffers, marketReport, updatePresence, validateMarket } from './lib/commerce-market.mjs';
import { maintenanceBoard, writeMarketBoard } from './lib/commerce-board.mjs';
import { roomWatch } from './lib/room-watch.mjs';
import { cjAccess, readSwitchBotCJ } from './lib/switchbot-cj.mjs';
import { windowsCJReport } from './lib/cj-windows.mjs';
import { permitted, policy, store } from './cloud/public-offers.mjs';
import { storeChanges, switchBotReport } from './lib/switchbot-sync.mjs';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
async function readJSON(path, fallback) { try { return JSON.parse(await readFile(path, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return fallback; throw Error('invalid_local_json', { cause: e }); } }
const rssEntities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'" };
// Decode XML once. CDATA is literal text and the output is never trusted as markup.
function decode(text) {
  const plain = text.replace(/<!\[CDATA\[([\s\S]*?)\]\]>|&(amp|lt|gt|quot|apos|#39);/g,
    (_, literal, entity) => literal ?? rssEntities[entity]);
  return plain.replace(/<[^<>]*>|[<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 240);
}
export function parseDiscovery(body, source, now) {
  if (source.kind === 'energy-star') {
    const rows = JSON.parse(body);
    if (!Array.isArray(rows)) throw Error('invalid_energy_star');
    return rows.filter(r => typeof r.markets === 'string' && /United States/.test(r.markets) && r.pd_id && r.brand_name && r.model_number)
      .map(r => ({ id: `${source.id}:${r.pd_id}`, sourceId: source.id, market: 'US', kind: 'certification-candidate', title: `${r.brand_name} ${r.model_number}`.slice(0, 240),
        brand: String(r.brand_name).slice(0, 100), model: String(r.model_number).slice(0, 100), sourceUrl: source.url,
        observedAt: now.toISOString(), sourceDate: r.date_qualified ?? null,
        reason: /[*,;/]|family/i.test(r.model_number) ? 'family_or_ambiguous_identifier' : 'certification_record_not_retail_identity_price_or_demand' }));
  }
  if (!/<rss\b/i.test(body) || !/<\/rss>\s*$/i.test(body) || /<!DOCTYPE|<!ENTITY/i.test(body)) throw Error('invalid_rss');
  const blocks = [...body.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/g)];
  if (blocks.length !== (body.match(/<item\b/g) ?? []).length) throw Error('truncated_rss');
  return blocks.map(([, item]) => {
    const field = name => decode(item.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)<\\/${name}>`))?.[1] ?? '');
    const title = field('title'), published = Date.parse(field('pubDate'));
    if (!title || !Number.isFinite(published)) throw Error('invalid_rss_item');
    const rawTraffic = field('ht:approx_traffic');
    const relevant = /\b(smart home|smart plug|thermostat|aqara|shelly|roborock|doorbell|robot vacuum|echo dot|echo show|homekit|hue|tapo|kasa)\b/i.test(title);
    return { id: digest(`${source.id}|${title}|${published}`).slice(0, 24), sourceId: source.id, market: 'US',
      kind: source.kind === 'trends-rss' ? 'search-spike' : 'manufacturer-news', title, sourceUrl: field('link') || source.url,
      observedAt: now.toISOString(), sourceDate: new Date(published).toISOString(), relevant,
      trafficBucket: rawTraffic || null, reason: source.kind === 'trends-rss' ? 'query_spike_not_product_sales_or_stable_volume' : 'manufacturer_announcement_not_independent_demand' };
  });
}

export function checkStoreHeaders(kind,headers,now=Date.now()){
  const servedAt=Date.parse(headers.get('date'));
  const age=Number(headers.get('age')??0);
  // Only robots.txt can extend the standard one-hour limit. Request revalidation on every cycle.
  const cache=headers.get('cache-control')??'';
  const seconds=kind==='store-policy' && !/no-cache|no-store/i.test(cache)
    ? Math.max(3600,Math.min(86400,Number(cache.match(/(?:^|,)\s*max-age=(\d+)\b/i)?.[1]??0))) : 3600;
  if (!Number.isFinite(servedAt) || !Number.isFinite(age) || age<0 || age>seconds || servedAt>now+60000 || servedAt<now-seconds*1000) throw Error('old_store_response');
}

export async function fetchSource(source, config, fetcher = fetch) {
  const url = new URL(source.url);
  // SwitchBot US terms §12(i). The Windows scheduler never reads the storefront.
  if (/(^|\.)switch-bot\.com\.?$/i.test(url.hostname)) {
    const allowed=policy.source==='store' && permitted(policy,config.authorizedUSStore,new Date()) &&
      url.origin==='https://us.switch-bot.com' && !url.search && !url.hash &&
      (url.pathname==='/robots.txt' || store.tracked.some(t=>policy.approvedVariants.includes(t.variantId) &&
        ['/products/'+t.handle,'/products/'+t.handle+'.js'].includes(url.pathname)));
    if(!allowed) throw Error('switchbot_written_exception_required');
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port || isIP(url.hostname) || /(^|\.)amazon\./i.test(url.hostname)) throw Error('unsupported_feed_destination');
  const addresses = await lookup(url.hostname, { all: true });
  if (addresses.some(({ address }) => /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.|::1$|f[cd]|fe80|::ffff:)/i.test(address))) throw Error('private_feed_destination');
  const accept = ({'store-page':'text/html','store-policy':'text/plain','store-json':'application/json, text/javascript, */*','energy-star':'application/json','merchant-json':'application/json'})[source.kind] ?? 'application/rss+xml, application/xml, text/xml';
  const response = await fetcher(url, { redirect: 'error', signal: AbortSignal.timeout(config.timeoutMs), headers: { Accept:accept, 'Accept-Language':'en-US', 'User-Agent': 'FlowHomeLocalResearch/1.0',
    ...(source.kind==='store-policy'?{'Cache-Control':'no-cache'}:{}) } });
  if (source.kind.startsWith('store-')) checkStoreHeaders(source.kind,response.headers);
  if (!response.ok || Number(response.headers.get('content-length') ?? 0) > config.maxFeedBytes) throw Error('feed_http_or_size');
  const reader = response.body.getReader(); const chunks = []; let size = 0;
  try { for (;;) { const { done, value } = await reader.read(); if (done) break; size += value.byteLength; if (size > config.maxFeedBytes) throw Error('feed_too_large'); chunks.push(value); } }
  finally { await reader.cancel().catch(() => {}); }
  return Buffer.concat(chunks).toString('utf8');
}

export async function runCommerceCycle({ project = ROOT, now = new Date(), network = true, force = false, fetcher = fetchSource,
  cjEnv=process.env, cjFetch=fetch, amazonEnv=process.env, amazonClient } = {}) {
  if (process.env.FLOWHOME_DAILY_KILL_SWITCH === 'true') return {status:'stopped'};
  const config = await loadCommerceConfig(project);
  const registry = await readJSON(join(project, 'data/commerce-market.json'), null);
  if (registry) validateMarket(registry);
  const retailers=await loadSources(project);
  const rooms=await readJSON(join(project,'data/rooms.json'), []);
  const profiles=await readJSON(join(project,'data/market-preview.json'), []);
  const directory = join(project, 'reports/commerce'); await mkdir(join(directory, 'inbox'), { recursive: true });
  // Same project lock as the existing daily runner: never overlap its catalog/QA work.
  await mkdir(join(project, 'reports/daily'), { recursive: true });
  const lockPath = join(project, 'reports/daily/.flowhome-daily.lock'); let lock;
  try { lock = await open(lockPath, 'wx'); } catch (e) { if (e.code === 'EEXIST') return { status: 'locked' }; throw e; }
  try {
    await lock.writeFile(JSON.stringify({ pid: process.pid, startedAt: now.toISOString(), task: 'commerce-cycle' }));
    let state = await readJSON(join(directory, 'state.json'), { schemaVersion: 1, offers: [], performance: [], demand: [], discoveries: [], receipts: {} });
    if (state.schemaVersion !== 1 || !['offers', 'performance', 'demand', 'discoveries'].every(k => Array.isArray(state[k])) || !state.receipts) throw Error('invalid_state');
    const inputs = (await readdir(join(directory, 'inbox'))).filter(n => /^[a-zA-Z0-9_-]+\.json$/.test(n)).sort();
    if (!(await lstat(join(project,'src/content/products'))).isDirectory()) throw Error('missing_catalog');
    const catalog=readProducts(project), deals=readDeals(project);
    state.catalogIdentities = Object.fromEntries(catalog.map(p => [p.slug, productKey(p.brand, p.model ?? p.name)]));
    const files = [];
    for (const name of inputs) {
      const info = await lstat(join(directory,'inbox',name));
      if (!info.isFile() || info.size>config.maxFeedBytes) {
        files.push({name,content:null,hash:digest([info.size,info.mtimeMs])});
        continue;
      }
      const body = await readFile(join(directory,'inbox',name));
      files.push({name,content:body.length > config.maxFeedBytes ? null : body.toString('utf8'), hash:digest(body.toString('utf8'))});
    }
    const access=cjAccess(config.switchBotCJ,now,cjEnv);
    const permission=lookupAccess(amazonEnv);
    const ids=lookupIds(catalog);
    const identityKey=digest([permission,ids]);
    const kpis=await readJSON(join(directory,'kpis.local.json'),null).catch(()=>null);
    const amazon=await readJSON(join(directory,'amazon-summary.local.json'),null).catch(()=>null);
    const inputHash = digest({ schema:11, profiles, amazon:amazonCuts(amazon,now), kpis:metrics(kpis,now), rooms, config, access, permission, registry, retailers, catalog, deals, files: files.map(f => [f.name,f.hash]) });
    const remoteHash = digest([config.sources,config.commercialSources,registry,retailers,config.switchBotCJ,access,config.localProductLinks]);
    const fetchDue = network && (force || remoteHash !== state.remoteHash || +now >= +nextRefresh(state.lastNetworkAt,config,now));
    const due = +now >= +nextRefresh(state.lastRunAt,config,now) || +now>=Date.parse(state.nextBoundary);
    const lookupDue=network && permission==='ready' && ids.length>0 && (force || state.identityKey!==identityKey ||
      +now>=+nextRefresh(state.identityCheck?.checkedAt,config,now));
    if (!force && !fetchDue && !lookupDue && !due && state.inputHash === inputHash) return {status:'not_due',lastRunAt:state.lastRunAt};
    if (lookupDue) {
      state.identityCheck=await checkIdentities(ids,amazonEnv,now,amazonClient);
      state.identityKey=identityKey;
    } else if (permission!=='ready' || state.identityKey!==identityKey) {
      delete state.identityKey;
      delete state.identityCheck;
    }
    const outcomes = fetchDue ? [] : (state.outcomes ?? []);
    const errors = fetchDue ? [] : [...(state.sourceErrors ?? [])];
    if (fetchDue) {
      for (const source of [...config.sources, ...config.commercialSources.filter(s => s.kind === 'merchant-json' && s.url)]) {

        try {
          const body = await fetcher(source, config);
          if (source.kind === 'merchant-json') {
            const envelope = JSON.parse(body); if (envelope.sourceId !== source.id) throw Error('source_identity_mismatch');
            const incoming = ingestEnvelope(envelope, config, now); state = { ...state, ...mergeEvidence(state, incoming) };
            if (incoming.rejected.length) errors.push({source:source.id,reason:'rows_rejected'});
            outcomes.push({ source: source.id, status: 'received', rows: incoming.offers.length, rejected: incoming.rejected });
          } else {
            const discoveries = parseDiscovery(body, source, now);
            state.discoveries = [...new Map([...state.discoveries, ...discoveries].map(r => [r.id, r])).values()].slice(-1000);
            outcomes.push({ source: source.id, status: 'received', rows: discoveries.length, relevant: discoveries.filter(r => r.relevant || r.kind === 'certification-candidate').length, digest: digest(body) });
          }
        } catch { outcomes.push({ source: source.id, status: 'unavailable_or_invalid' }); errors.push({ source: source.id, reason: 'source_unavailable_or_invalid_prior_evidence_still_expires' }); }
      }
      if (registry) {
        const previous=state.market;
        state.market=await collectMarket(registry,{...config,skipSwitchBotStore:fetcher===fetchSource},now,fetcher,state);
        state.storeChanges=Object.fromEntries(registry.stores.map(s=>[s.id,storeChanges(previous,state.market,s.id)]));
        state.switchBotChanges=state.storeChanges.switchbot;
        state.marketPresence=updatePresence(state.marketPresence,state.market,now);
        for (const issue of state.market.issues) errors.push({source:issue.source,reason:issue.part});
      }
      if (retailers) state.retailSources=await collectSources(retailers,catalog,config,now,fetcher,state.retailSources);
      if(project===ROOT)state.cjAccount=await windowsCJReport(project,config.switchBotCJ,now,config.localProductLinks);
      if(config.localProductLinks && state.cjAccount?.productLinks?.status!=='ready')
        errors.push({source:'switchbot-links',reason:'cj_link_unconfirmed'});
      state.switchBotCJ=await readSwitchBotCJ(config.switchBotCJ,now,cjEnv,cjFetch,config.timeoutMs);
      if(!['disabled','received'].includes(state.switchBotCJ.status)) errors.push({source:'switchbot-cj-us',reason:state.switchBotCJ.status});
      state.lastNetworkAt=now.toISOString();
      state.remoteHash=remoteHash;
      state.sourceErrors=[...errors];
    }
    if (!fetchDue && (access!=='ready' || state.remoteHash!==remoteHash)) {
      state.switchBotCJ={status:access==='ready'?'awaiting_refresh':access,items:[],fetched:0};
      // Force a new read after credentials or consent return, even on the same day.
      if (access!=='ready' && state.remoteHash!==remoteHash) delete state.remoteHash;
    }
    for (const file of files) {
      if (file.content===null) { errors.push({file:file.name,reason:'import_too_large'}); continue; }
      if (state.receipts[file.hash]) {
        if (state.receipts[file.hash].rejected?.length) errors.push({file:file.name,reason:'rows_rejected'});
        continue;
      }
      try {
        const incoming = ingestEnvelope(JSON.parse(file.content), config, now);
        state = { ...state, ...mergeEvidence(state, incoming) };
        if (incoming.rejected.length) errors.push({file:file.name,reason:'rows_rejected'});
        state.receipts[file.hash] = { importedAt: now.toISOString(), file: file.name, rejected: incoming.rejected };
      } catch { errors.push({ file: file.name, reason: 'invalid_or_untrusted_import' }); }
    }
    if (!registry || state.market?.fingerprint!==digest(registry)) delete state.market;
    if (!retailers) delete state.retailSources;
    // Derived offers are reconstructed from fresh, independently verified observations
    // on each pass. A missing variant or a withdrawn permission immediately removes it.
    const managed=new Set(config.commercialSources.filter(s=>s.kind==='storefront-us').map(s=>s.id));
    state.offers=state.offers.filter(o=>!o.storefront && !managed.has(o.sourceId));
    if (state.market) state.offers.push(...licensedStoreOffers(state.market,config,now));
    const evaluated = evaluateCatalog(state, config, now);
    const market=marketReport(state,config,now);
    const approvedKeys = new Set(config.approvedProducts.map(p => productKey(p.brand, p.model)));
    const covered = new Set(evaluated.filter(e=>e.view).map(e=>e.slug));
    const views=evaluated.flatMap(e=>e.view?[e.view]:[]).slice(0,60);
    const sources=sourceReport(retailers,state.retailSources,catalog,now);
    errors.push(...sources.issues);
    const care=catalogCare({catalog,deals,market,views,sources,changes:state.storeChanges,lookup:state.identityCheck,now});
    const {catalogReview,promotions}=care;
    const {history,watch}=roomWatch({rooms,catalogReview,previous:state.roomHistory,networkAt:state.lastNetworkAt,now});
    state.roomHistory=history;
    errors.push(...care.issues);
    state.nextBoundary=care.summary.nextBoundary;
    const maintenance={...care.summary,identityAccess:permission,identityCheckedAt:state.identityCheck?.checkedAt??null,
      identityBatches:lookupDue?state.identityCheck.batches:0};
    const queue = [...catalog.filter(p=>!covered.has(p.slug)).map(p => ({ key: productKey(p.brand, p.model ?? p.name), slug: p.slug, name: p.name, state: 'review', reason: 'catalog_record_not_current_price_or_income_evidence' })),
      ...state.offers.filter(o => !approvedKeys.has(o.key)).map(o => ({ key: o.key, name: `${o.brand} ${o.model}`, state: 'review', source: o.sourceUrl, reason: 'new_merchant_model_requires_editorial_identity_review' })),
      ...state.discoveries.filter(r => r.relevant || r.kind === 'certification-candidate').map(r => {
        const source = config.sources.find(s => s.id === r.sourceId);
        const stale = !source || +now - Date.parse(r.observedAt) > (source.maxAgeHours ?? 24) * 3600000
          || (r.kind !== 'certification-candidate' && +now - Date.parse(r.sourceDate) > (source.maxAgeHours ?? 24) * 3600000);
        return { key: r.id, name: r.title, state: stale ? 'stale' : 'review', source: r.sourceUrl, reason: stale ? 'discovery_too_old_for_current_interest' : r.reason };
      })];
    const candidates = state.discoveries.filter(r=>r.kind==='certification-candidate');
    const models = new Map();
    for (const candidate of candidates) {
      const key=productKey(candidate.brand,candidate.model);
      if (candidate.reason==='family_or_ambiguous_identifier' || approvedKeys.has(key) || Object.values(state.catalogIdentities).includes(key)) continue;
      const source=config.sources.find(s=>s.id===candidate.sourceId);
      if (!source || !(Date.parse(candidate.observedAt)<=+now && +now-Date.parse(candidate.observedAt)<source.maxAgeHours*3600000)) continue;
      if (!models.has(key)) models.set(key,{brand:candidate.brand,model:candidate.model,source:candidate.sourceId,ids:[],stage:'check_retail_identity'});
      models.get(key).ids.push(candidate.id);
    }
    const research = [...models.values()].sort((a,b)=>a.brand.localeCompare(b.brand)||a.model.localeCompare(b.model));
    const switchBotCJ=switchBotReport(state,config,market,evaluated,now,registry,profiles);
    if(config.localProductLinks && switchBotCJ.summary.linkStatus==='ready' &&
       switchBotCJ.rows.some(r=>r.available && r.reason!=='local_link' &&
         registry.stores.find(s=>s.id==='switchbot')?.tracked.some(t=>t.variantId===r.variantId)))
      errors.push({source:'switchbot-links',reason:'review_missing_link'});
    if(switchBotCJ.status==='received' && !switchBotCJ.candidates.length) {
      errors.push({source:'switchbot-cj-us',reason:switchBotCJ.fetched?'no_valid_products':'empty_feed'});
    }
    const report = { research, schemaVersion: 1, generatedAt: now.toISOString(), catalogReview, maintenance, promotions, outcomes, errors, queue: [...new Map(queue.map(q => [q.key, q])).values()], evaluations: evaluated,
      market, switchBotCJ, cjAccount:state.cjAccount??null, watch, nextScheduledCheck:nextRefresh(state.lastNetworkAt,config,now).toISOString(),
      summary: { catalogRecords: catalog.length, distinctResearchModels:research.length, discoveryRecords: state.discoveries.length, eligibleFeatured: evaluated.filter(r => r.state === 'featured').length, currentListings: evaluated.filter(r => r.view).length },
      limits: ['Search spikes are not purchasing intent.', 'Manufacturer/certification feeds do not grant commerce rights.', 'Store totals are not attributed to individual products.', 'Amazon identity checks never establish price or stock.'] };
    if (project===ROOT && fetchDue && fetcher===fetchSource && process.env.FLOWHOME_SCOUT_DISABLED!=='true') {
      try {
        const {runScout}=await import('./discovery/us-scout.mjs');
        report.scout=await runScout({project,now,report,state,products:catalog,config});
        if(report.scout.partial)errors.push({source:'opportunities',reason:'partial_discovery'});
      } catch {
        errors.push({source:'opportunities',reason:'selection_unavailable'});
      }
    }

    await atomic(join(directory, 'report.json'), report);
    await atomic(join(directory,'v8.html'),commercialBoard(report,kpis,amazon));
    state = { ...state, lastRunAt: now.toISOString(), inputHash, outcomes };
    if (registry) await writeMarketBoard(directory,report);
    await atomic(join(directory,'mantenimiento.html'),maintenanceBoard(report));
    await atomic(join(directory,'deal-report.json'),promotions);
    await atomic(join(directory, 'state.json'), state);
    return { status: errors.length ? 'completed_with_source_limits' : 'completed', ...report.summary, maintenance, privateUSVariants:market.rows.length,
      available:market.rows.filter(r=>r.available).length, localSwitchBotLinks:switchBotCJ.summary.localLinks,
      researchShortlist:market.shortlist.length, outcomes, errors };
  } finally { await lock.close(); await unlink(lockPath); }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args=process.argv.slice(2);
  if (args.some(a=>!['--watch','--force','--offline','--status','--stop'].includes(a))) throw Error('unsupported_argument');
  try {
    const force=args.includes('--force'), offline=args.includes('--offline');
    const result=args.includes('--status') ? await commerceStatus(ROOT)
      : args.includes('--stop') ? await requestStop(ROOT)
      : args.includes('--watch') ? await watchCommerce({project:ROOT,run:runCommerceCycle,force,offline})
      : await runCommerceCycle({force,network:!offline});
    console.log(JSON.stringify(result,null,2));
  } catch { console.error('Local cycle failed. Inspect local inputs. Nothing was published.'); process.exitCode=1; }
}

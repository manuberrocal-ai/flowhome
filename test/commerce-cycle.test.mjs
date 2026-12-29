import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { once } from 'node:events';
import { ingestEnvelope, mergeEvidence, evaluateCatalog, publicCatalog } from '../scripts/lib/commerce-cycle-core.mjs';
import { runCommerceCycle, parseDiscovery } from '../scripts/commerce-cycle.mjs';
import { commerceStatus, nextRefresh, requestStop, watchCommerce } from '../scripts/lib/commerce-watch.mjs';
import { createPreview } from '../scripts/commerce-preview.mjs';
import { matchesCatalogQuery } from '../src/lib/catalog-filter.js';

const now = new Date('2026-12-16T12:00:00Z');
const until = '2027-01-01T00:00:00Z';
const baseConfig = JSON.parse(await readFile(new URL('../data/commerce-cycle.json', import.meta.url), 'utf8'));
function fixture(price = 100, rate = .05, role = 'primary') {
  const config = structuredClone(baseConfig); config.sources = [];
  config.commercialSources = [{ id: 'fixture', hosts: ['shop.example.test'], scopes: ['offers', 'commission', 'performance', 'demand'], validUntil: until, rightsEvidence: 'ISOLATED TEST ONLY; no real merchant entitlement' }];
  config.approvedProducts = [{ slug: 'demo-device', brand: 'Fixture', model: 'TEST-1', name: 'DEMO device — synthetic test', market: 'US', role,
    purpose: 'Synthetic test of a useful household task.', conditions: 'Do not purchase; this item does not exist.', editorialEvidence: 'Isolated test review', editorialConfidence: .9, editorialCostUSD: 1,
    validUntil: until, stores: { 'Demo Store': { sku: 'TEST-1', url: 'https://shop.example.test/test-1' } } }];
  const identity = { market: 'US', store: 'Demo Store', sku: 'TEST-1', model: 'TEST-1', brand: 'Fixture', sourceUrl: 'https://shop.example.test/feed' };
  const envelope = { schemaVersion: 1, sourceId: 'fixture', offers: [{ ...identity, price, currency: 'USD', availability: 'in-stock', url: 'https://shop.example.test/test-1',
    observedAt: '2026-12-16T11:00:00Z', validUntil: '2026-12-17T11:00:00Z', commissionRate: rate, commissionValidUntil: until, commissionSource: 'https://shop.example.test/terms' }],
    performance: [{ ...identity, periodId: 'test-current', periodStart: '2026-11-16T00:00:00Z', periodEnd: '2026-12-16T00:00:00Z', attribution: 'product-store', clicks: 100, purchases: 10, returns: 1, earnedCommissionUSD: 45, costsUSD: 2 }],
    demand: [{ ...identity, periodId: 'demand-current', periodStart: '2026-11-16T00:00:00Z', periodEnd: '2026-12-16T00:00:00Z', metric: 'US-search-clicks', value: 1000 }] };
  return { config, envelope, identity };
}
function evaluate(f) { const state = ingestEnvelope(f.envelope, f.config, now); return { state, result: evaluateCatalog(state, f.config, now)[0] }; }

test('a reviewed new model without conversion history is searchable but never profit-featured', () => {
  const f = fixture(); f.envelope.performance = []; f.envelope.demand = [];
  f.config.approvedProducts[0].category = 'robot-vacuum';
  const { state, result } = evaluate(f);
  assert.equal(result.grossCommissionUSD, 5); assert.equal(result.state, 'listed');
  const [product] = publicCatalog(state, f.config, now).products;
  assert.equal(product.featured, false); assert.equal(product.brand, 'Fixture');
  assert.equal(product.installation, null);
  assert.equal(matchesCatalogQuery(product, 'TEST-1', 'robot-vacuum'), true);
  assert.equal(matchesCatalogQuery(product, 'fixture', 'robot-vacuum', 'plug-and-play'), false);
  assert.equal(publicCatalog(state, f.config, new Date('2026-12-18T00:00:00Z')).products.length, 0);
  assert.equal('grossCommissionUSD' in product, false);
  f.config.approvedProducts[0].installation = 'plug-and-play';
  assert.equal(evaluate(f).result.view.installation, null, 'a setup value alone is not evidence');
  f.config.approvedProducts[0].installationEvidence = 'Isolated test of documented setup review';
  assert.equal(evaluate(f).result.view.installation, 'plug-and-play');
});

test('a viral cheap product with a high percentage never wins a featured position', () => {
  const f = fixture(.20, .5); f.envelope.demand[0].value = 1_000_000;
  const { result } = evaluate(f);
  assert.equal(result.grossCommissionUSD, .1);
  assert.equal(result.state, 'listed');
  assert.ok(result.reasons.includes('insignificant_commission_usd'));
  f.config.approvedProducts[0].role = 'accessory';
  assert.equal(evaluate(f).result.state, 'complement');
});
test('net dollars use conversion, returns and costs; missing evidence is not zero', () => {
  const f = fixture(); const { result } = evaluate(f);
  assert.equal(result.state, 'featured'); assert.equal(result.grossCommissionUSD, 5);
  assert.equal(result.netCommissionPerOrderUSD, 4.5);
  assert.ok(Math.abs(result.expectedNetPer100ClicksUSD - 42) < 1e-8);
  f.envelope.performance[0].costsUSD = null;
  assert.equal(evaluate(f).result.expectedNetPer100ClicksUSD, null);
  f.config.hypotheses.costPerClickUSD = 0;
  assert.ok(evaluate(f).result.assumptions.includes('costPerClickUSD'));
  assert.equal(evaluate(f).result.state, 'listed');
});
test('zero purchases remain zero; aggregate store totals cannot be attributed', () => {
  const f = fixture(); f.envelope.performance[0].purchases = 0; f.envelope.performance[0].returns = 0;
  assert.equal(evaluate(f).result.performance.purchases, 0);
  assert.notEqual(evaluate(f).result.state, 'featured');
  f.envelope.performance[0].attribution = 'store-total';
  const data = ingestEnvelope(f.envelope, f.config, now);
  assert.equal(data.performance.length, 0); assert.equal(data.rejected[0].reason, 'unattributed_or_invalid_performance');
});
test('expensive products are not automatically better and costs can make them unviable', () => {
  const f = fixture(2000, .03); f.envelope.performance[0].purchases = 1; f.envelope.performance[0].returns = 0; f.envelope.performance[0].costsUSD = 100;
  assert.ok(evaluate(f).result.expectedNetPer100ClicksUSD < 0);
  assert.notEqual(evaluate(f).result.state, 'featured');
});
test('feedback compares equal non-overlapping periods only and never sums repeat imports', () => {
  const f = fixture();
  f.envelope.demand.push({ ...f.envelope.demand[0], periodId: 'prior', periodStart: '2026-10-17T00:00:00Z', periodEnd: '2026-11-16T00:00:00Z', value: 500 });
  f.envelope.performance.push({ ...f.envelope.performance[0], periodId: 'prior', periodStart: '2026-10-17T00:00:00Z', periodEnd: '2026-11-16T00:00:00Z', purchases: 2, returns: 0 });
  const { state, result } = evaluate(f); assert.equal(result.growth, 1); assert.equal(result.priorPerformance.purchases, 2);
  assert.equal(mergeEvidence(state, state).performance.length, 2);
  f.envelope.demand[1].periodStart = '2026-10-18T00:00:00Z';
  assert.equal(evaluate(f).result.growth, null);
});
test('new exact model can list without an Astro content file; mismatches and stale approvals cannot', () => {
  const f = fixture(); assert.equal(publicCatalog(evaluate(f).state, f.config, now).products[0].slug, 'demo-device');
  f.envelope.offers[0].model = 'TEST-1 family'; assert.equal(evaluate(f).result.state, 'review');
  f.envelope.offers[0].model = 'TEST-1'; f.config.approvedProducts.push(structuredClone(f.config.approvedProducts[0]));
  assert.ok(evaluateCatalog(evaluate(f).state, f.config, now).every(r => !r.view));
});
test('price changes, out-of-stock and expiry never revive older offers or disclose margin', () => {
  const f = fixture(); const state = evaluate(f).state;
  const next = structuredClone(f.envelope); next.offers[0].observedAt = '2026-12-16T11:30:00Z'; next.offers[0].validUntil = '2026-12-16T12:30:00Z'; next.offers[0].price = 80;
  const changed = mergeEvidence(state, ingestEnvelope(next, f.config, now));
  assert.equal(publicCatalog(changed, f.config, now).products[0].price, 80);
  assert.equal(publicCatalog(changed, f.config, new Date('2026-12-16T13:00:00Z')).products.length, 0);
  assert.doesNotMatch(JSON.stringify(publicCatalog(changed, f.config, now)), /commission|costs|margin|performance|hypothes|expectedNet/i);
  next.offers[0].availability = 'out-of-stock';
  assert.equal(publicCatalog(ingestEnvelope(next, f.config, now), f.config, now).products.length, 0);
});
test('RSS discovery decodes entities once and keeps CDATA literal in text fields', () => {
  const source = { kind: 'trends-rss', id: 'daily', url: 'https://example.org/feed' };
  const parse = title => parseDiscovery('<rss><item><title>' + title +
    '</title><pubDate>Tue, 15 Dec 2026 12:00:00 GMT</pubDate>' +
    '<link>https://example.org/?one=1&amp;two=2</link></item></rss>', source, now)[0];
  const record = parse('Tapo &amp;lt; &amp; Kasa &lt;b&gt;Doorbell&lt;/b&gt;');
  assert.equal(record.title, 'Tapo &lt; & Kasa Doorbell');
  assert.equal(record.sourceUrl, 'https://example.org/?one=1&two=2');
  assert.equal(parse('<![CDATA[Echo &amp; Hue]]>').title, 'Echo &amp; Hue');
  assert.doesNotMatch(parse('Tapo <b<em>> and &lt;unfinished').title, /[<>]/);
});
test('unknown providers, Amazon content, malformed RSS and conflicting observations fail closed', () => {
  const f = fixture(); const data = evaluate(f).state;
  const changed = structuredClone(data); changed.offers[0].price++;
  assert.throws(() => mergeEvidence(data, changed), /conflicting/);
  f.envelope.sourceId = 'unapproved'; assert.throws(() => ingestEnvelope(f.envelope, f.config, now), /untrusted/);
  f.envelope.sourceId = 'fixture'; f.envelope.offers[0].url = 'https://www.amazon.com/dp/B09B8V1LZ3';
  assert.equal(ingestEnvelope(f.envelope, f.config, now).offers.length, 0);
  assert.throws(() => parseDiscovery('<rss><item>broken</rss>', { kind: 'trends-rss' }, now), /truncated/);
  assert.throws(() => parseDiscovery('<!DOCTYPE x><rss></rss>', { kind: 'trends-rss' }, now), /invalid/);
});
test('full isolated cycle: ingestion, no duplicate run, source outage, API expiry and private file boundary', async t => {
  const project = await mkdtemp(join(tmpdir(), 'flowhome-commerce-test-'));
  t.after(async () => { assert.ok(resolve(project).startsWith(resolve(tmpdir()) + '\\flowhome-commerce-test-') || resolve(project).startsWith(resolve(tmpdir()) + '/flowhome-commerce-test-')); await rm(project, { recursive: true, force: true }); });
  const f = fixture();
  f.config.sources = [{ id: 'offline-news', kind: 'news-rss', url: 'https://news.example.test/feed' }];
  for (const dir of ['data', 'src/content/products', 'reports/commerce/inbox', 'dist']) await mkdir(join(project, dir), { recursive: true });
  await writeFile(join(project, 'data/commerce-cycle.json'), JSON.stringify(f.config));
  await writeFile(join(project, 'reports/commerce/inbox/test.json'), JSON.stringify(f.envelope));
  await writeFile(join(project, 'dist/index.html'), '<h1>Isolated fixture</h1>');
  const first = await runCommerceCycle({ project, now, fetcher: async () => { throw Error('network unavailable'); } });
  assert.equal(first.status, 'completed_with_source_limits'); assert.equal(first.currentListings, 1);
  assert.equal((await runCommerceCycle({ project, now, network: false })).status, 'not_due');
  await writeFile(join(project, 'reports/commerce/inbox/corrupt.json'), '{');
  assert.equal((await runCommerceCycle({ project, now, network: false })).status, 'completed_with_source_limits');
  const state = JSON.parse(await readFile(join(project, 'reports/commerce/state.json'), 'utf8')); assert.equal(state.performance.length, 1);
  let clock = now;
  const server = createPreview({ project, now: () => clock }); server.listen(0, '127.0.0.1'); await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const response = await fetch(origin + '/__local/catalog'); assert.equal(response.headers.get('cache-control'), 'no-store'); assert.equal((await response.json()).products[0].price, 100);
  assert.equal((await fetch(origin + '/reports/commerce/state.json')).status, 404);
  const staticRoot = join(project, 'frozen-editorial');
  await mkdir(staticRoot);
  await writeFile(join(staticRoot, 'index.html'), '<head></head><h1>Preserved editorial</h1>');
  const frozen = createPreview({ project, staticRoot, now: () => clock }); frozen.listen(0, '127.0.0.1'); await once(frozen, 'listening');
  t.after(() => new Promise(resolve => frozen.close(resolve)));
  const reference = 'http://127.0.0.1:' + frozen.address().port;
  const html=await (await fetch(reference)).text();
  assert.match(html, /Preserved editorial/);
  assert.match(html, /<meta name="flowhome-local-catalog" content="v1">/);
  assert.doesNotMatch(await readFile(join(staticRoot,'index.html'),'utf8'),/flowhome-local-catalog/);
  assert.equal((await (await fetch(reference + '/__local/catalog')).json()).products[0].price, 100);
  assert.equal((await fetch(reference + '/reports/commerce/state.json')).status, 404);
  clock = new Date('2026-12-18T12:00:00Z'); assert.equal((await (await fetch(origin + '/__local/catalog')).json()).products.length, 0);
  assert.equal((await (await fetch(reference + '/__local/catalog')).json()).products.length, 0);
});

test('duplicate slugs or retailer SKUs across models cannot produce public listings', () => {
  const mismatch = fixture(); const incoming = ingestEnvelope(mismatch.envelope, mismatch.config, now);
  incoming.catalogIdentities = { 'demo-device': 'US:different-brand:different-model' };
  assert.equal(publicCatalog(incoming, mismatch.config, now).products.length, 0, 'existing catalog identity must agree with curated mapping');
  for (const collision of ['slug', 'sku']) {
    const f = fixture(); const p = structuredClone(f.config.approvedProducts[0]); p.model = 'TEST-2';
    if (collision === 'slug') p.stores['Demo Store'].sku = 'TEST-2'; else p.slug = 'different-slug';
    f.config.approvedProducts.push(p);
    assert.equal(evaluateCatalog(ingestEnvelope(f.envelope, f.config, now), f.config, now).filter(r => r.view).length, 0);
  }
});

test('observed conversion changes reorder eligible products without favoring higher prices', () => {
  const a = fixture(), b = fixture(80);
  b.config.approvedProducts[0].slug = 'second-device'; b.config.approvedProducts[0].model = 'TEST-2';
  b.config.approvedProducts[0].stores['Demo Store'] = { sku: 'TEST-2', url: 'https://shop.example.test/test-2' };
  for (const kind of ['offers', 'performance', 'demand']) for (const row of b.envelope[kind]) { row.model = 'TEST-2'; row.sku = 'TEST-2'; if (kind === 'offers') row.url = 'https://shop.example.test/test-2'; }
  a.config.approvedProducts.push(b.config.approvedProducts[0]);
  let state = mergeEvidence(ingestEnvelope(a.envelope, a.config, now), ingestEnvelope(b.envelope, a.config, now));
  assert.deepEqual(publicCatalog(state, a.config, now).products.map(p => p.slug), ['demo-device', 'second-device']);
  b.envelope.performance[0].purchases = 20;
  b.envelope.performance[0].periodStart = '2026-11-16T01:00:00Z'; b.envelope.performance[0].periodEnd = '2026-12-16T01:00:00Z';
  state = mergeEvidence(state, ingestEnvelope(b.envelope, a.config, now));
  assert.deepEqual(publicCatalog(state, a.config, now).products.map(p => p.slug), ['second-device', 'demo-device']);
  const cheap = fixture(.2, .5, 'accessory');
  assert.equal(evaluate(cheap).result.view.featured, false);
});

test('maintenance retires a licensed promotion at its exact expiry without fetching again',async t=>{
  const project=await mkdtemp(join(tmpdir(),'flowhome-promotion-'));
  t.after(()=>rm(project,{recursive:true,force:true}));
  for(const dir of ['data','src/content/products','reports/commerce/inbox']) await mkdir(join(project,dir),{recursive:true});
  const f=fixture();
  f.config.commercialSources[0].scopes.push('promotions');
  const end=new Date(+now+60000);
  Object.assign(f.envelope.offers[0],{promotion:true,validUntil:end.toISOString()});
  await writeFile(join(project,'data/commerce-cycle.json'),JSON.stringify(f.config));
  await writeFile(join(project,'reports/commerce/inbox/local.json'),JSON.stringify(f.envelope));
  const run=at=>runCommerceCycle({project,now:at,network:false,amazonEnv:{}});
  assert.equal((await run(now)).maintenance.activePromotions,1);
  assert.equal((await run(new Date(+end-1))).status,'not_due');
  assert.equal((await run(end)).maintenance.activePromotions,0);
  assert.equal((await commerceStatus(project,end)).activePromotions,0);
  assert.equal((await run(end)).status,'not_due');
});

test('promotion requires separate consent, explicit source evidence and an active offer', () => {
  const f = fixture();
  f.envelope.offers[0].promotion = true;
  assert.equal(evaluate(f).result.view.promotion, undefined);
  f.config.commercialSources[0].scopes.push('promotions');
  const { state } = evaluate(f);
  assert.equal(publicCatalog(state,f.config,now).products[0].promotion,true);
  assert.equal(publicCatalog(state,f.config,new Date(until)).products.length,0);
  f.config.commercialSources[0].scopes.pop();
  assert.equal(publicCatalog(state,f.config,now).products[0].promotion,undefined);
});

test('the clock follows the configured daily wall time and interval even after a missed slot',()=>{
  assert.equal(nextRefresh('2026-12-16T19:00:00Z',baseConfig,now).toISOString(),'2026-12-17T13:07:00.000Z');
  assert.equal(nextRefresh('2026-12-16T12:50:59Z',baseConfig,now).toISOString(),'2026-12-16T13:07:00.000Z');
  assert.equal(nextRefresh('2026-12-16T13:07:00Z',baseConfig,now).toISOString(),'2026-12-17T13:07:00.000Z');
  assert.equal(+nextRefresh(now.toISOString(),{...baseConfig, intervalHours:6},now),+now+21600000);
});

test('a losing observed period blocks a profitable estimate and remains private',()=>{
  const f=fixture();
  f.envelope.performance[0].earnedCommissionUSD=0;
  const {result,state}=evaluate(f);
  assert.equal(result.observedNetPer100ClicksUSD,-3);
  assert.equal(result.state,'listed');
  assert.ok(result.reasons.includes('insufficient_observed_net'));
  assert.equal('observedNetPer100ClicksUSD' in publicCatalog(state,f.config,now).products[0],false);
  f.envelope.performance[0].earnedCommissionUSD=null;
  assert.equal(evaluate(f).result.observedNetPer100ClicksUSD,null);
  state.offers[0].model='other';
  assert.equal(publicCatalog(state,f.config,now).products.length,0);
});

test('inbox refresh is independent of discovery, skips oversized inputs and resumes after sleep',async t=>{
  const project=await mkdtemp(join(tmpdir(),'flowhome-schedule-'));
  t.after(()=>rm(project,{recursive:true,force:true}));
  const f=fixture();
  f.config.sources=[{id:'test',kind:'energy-star',url:'https://example.test'}];
  for (const dir of ['data','src/content/products','reports/commerce/inbox']) await mkdir(join(project,dir),{recursive:true});
  await writeFile(join(project,'data/commerce-cycle.json'),JSON.stringify(f.config));
  let calls=0;
  const fetcher=async()=>{calls++; return '[]';};
  await runCommerceCycle({project,now,fetcher});
  const at=new Date(+now+60000);
  await writeFile(join(project,'reports/commerce/inbox/large.json'),' '.repeat(f.config.maxFeedBytes+1));
  await writeFile(join(project,'reports/commerce/inbox/demo.json'),JSON.stringify(f.envelope));
  const imported=await runCommerceCycle({project,now:at,fetcher});
  assert.equal(imported.currentListings,1);
  assert.equal(imported.errors[0].reason,'import_too_large');
  assert.equal(calls,1);
  assert.equal((await runCommerceCycle({project,now:at,fetcher})).status,'not_due');
  await runCommerceCycle({project,now:new Date('2026-12-16T15:00:00Z'),fetcher});
  assert.equal(calls,2);
  await runCommerceCycle({project,now:new Date('2026-12-16T15:01:00Z'),fetcher});
  assert.equal(calls,2);
});

test('watcher refuses a second owner, runs repeatedly and honors a local stop',async t=>{
  const project=await mkdtemp(join(tmpdir(),'flowhome-watch-'));
  await mkdir(join(project,'data'));
  await writeFile(join(project,'data/commerce-cycle.json'),JSON.stringify(baseConfig));
  let calls=0;
  const options={project,run:async()=>({status:++calls?'not_due':'failed'}),pollMs:25,stopMs:10};
  const watcher=watchCommerce(options);
  t.after(async()=>{
    await requestStop(project);
    await watcher;
    await rm(project,{recursive:true,force:true});
  });
  for (let i=0;i<100 && calls<2;i++) await new Promise(done=>setTimeout(done,20));
  assert.ok(calls>=2);
  assert.equal((await commerceStatus(project)).running,true);
  assert.equal((await watchCommerce(options)).status,'already_running');
  await requestStop(project);
  assert.equal((await watcher).status,'stopped');
  assert.equal((await commerceStatus(project)).running,false);
});

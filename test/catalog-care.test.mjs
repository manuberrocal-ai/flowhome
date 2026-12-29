import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, writeFile, mkdir, mkdtemp, rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {readProducts, readDeals} from '../scripts/lib/content-utils.mjs';
import {catalogCare,checkIdentities,lookupAccess,lookupIds,reviewDeals,summarizeDeals} from '../scripts/lib/catalog-care.mjs';
import {linkHealth,checkCommercialLinks} from '../scripts/maintenance/link-check.mjs';
import {runCommerceCycle} from '../scripts/commerce-cycle.mjs';
import {maintenanceBoard} from '../scripts/lib/commerce-board.mjs';
import {getCommerceData} from '../src/lib/commerce-data.ts';
import {storeChanges} from '../scripts/lib/switchbot-sync.mjs';

const now=new Date('2026-12-16T16:30:00Z');
const products=readProducts(),deals=readDeals();
const p=products.find(r=>r.slug==='switchbot-hub-2');
const env={AMAZON_CREATORS_CLIENT_ID:'test-id',AMAZON_CREATORS_CLIENT_SECRET:'test-only',AMAZON_CREATORS_VERSION:'3.1',
  AMAZON_PARTNER_TAG:'flowhomedev-20',AMAZON_DISCOVERY_APPROVED:'true',AMAZON_CATALOG_CHECK_ENABLED:'true'};
const review=(changes={})=>catalogCare({catalog:[p],deals:[],views:[],market:{rows:[]},now,...changes});
const start='2026-12-16T16:00:00Z', end='2026-12-16T17:00:00Z';
const deal={slug:'mock-deal',productSlug:p.slug,asin:p.asin,affiliateUrl:p.affiliateUrl,startDate:start,endDate:end};
const ref={store:p.brand,sku:'test',variant:'one',available:true,price:42,observedAt:start,validUntil:end,market:'US',
  currency:'USD',catalogReference:p.slug,directCheck:true};

test('historical products retain destinations and provenance without manual values',()=>{
  const legacy=products.filter(p=>p.priceSource==='manual' && p.priceLastChecked<='2026-07-18');
  assert.equal(legacy.length,28);
  const direct=legacy.filter(p=>p.slug!=='google-nest-hub-2nd-gen');
  assert.equal(direct.length,27);
  assert.deepEqual(lookupIds(legacy),direct.map(p=>p.asin).sort());
  assert.equal(review({catalog:legacy}).summary.validDestinations,28);
  for (const row of legacy) {
    assert.equal(linkHealth(row,now).status,'retired');
    assert.equal(getCommerceData(row,now).displayPrice,undefined);
    assert.equal(getCommerceData(row,now).displayRating,undefined);
    assert.equal(row.ownerRating,null); assert.equal(row.ownerRatingCount,null);
    assert.equal(row.price,undefined); assert.equal(row.originalPrice,undefined); assert.equal(row.discountPct,undefined);
  }
  const old=deals.filter(d=>d.endDate==='2026-07-15');
  assert.equal(old.length,5); assert.ok(old.every(d=>d.archived && !d.featured));
  assert.ok(reviewDeals(old,products,now).every(d=>d.state==='archived' && d.linkValid && d.window==='expired'));
});

test('stale amounts, an old rating, missing dates and future dates cannot be laundered by editing the page',()=>{
  assert.equal(linkHealth({...p,price:15,dateUpdated:'2026-12-16'},now).status,'stale');
  assert.equal(linkHealth({...p,priceLastChecked:'2026-12-16',ownerRating:5},now).status,'stale');
  for (const priceLastChecked of ['2026-02-30','invalid','2027-01-01']) assert.equal(linkHealth({...p,priceLastChecked},now).status,'unknown');
  assert.equal(linkHealth({updatedAt:'2026-12-16'},now).status,'unknown');
  assert.equal(review({catalog:[{...p,price:20,priceLastChecked:'2026-12-16'}]}).summary.held,1);
  assert.equal(review({catalog:[{...p,asin:'B000123456'}]}).summary.validDestinations,0);
  assert.deepEqual(lookupIds([p,{...p,slug:'duplicate-asin'}]),[]);
  assert.deepEqual(lookupIds([{...p,catalogActive:false}]),[]);
});

test('calendar boundaries use UTC and offsets, archive always wins and dates cannot create a deal',()=>{
  const status=fields=>reviewDeals([{...deal,...fields}],[p],now)[0].state;
  assert.equal(status({}),'needs_evidence');
  assert.equal(status({archived:true}),'archived');
  assert.equal(status({endDate:'2026-12-16T13:30:00-03:00'}),'expired');
  assert.equal(status({startDate:'2026-12-15',endDate:'2026-12-16'}),'expired');
  assert.equal(status({startDate:'2026-12-16T16:31:00Z'}),'upcoming');
  assert.equal(status({endDate:'2026-02-30'}),'unknown');
  assert.equal(status({startDate:undefined}),'invalid');
  assert.equal(status({productSlug:'other'}),'invalid');
  assert.equal(status({affiliateUrl:'https://example.test/'}),'invalid');
  assert.equal(checkCommercialLinks({items:[{...deal,archived:true,asin:'bad'}],now}).broken.length,1);
  const rows=reviewDeals([deal],[p],now);
  assert.equal(summarizeDeals(rows,[],now).active,0);
  const views=[{slug:'approved',promotion:true,observedAt:start,validUntil:end},{promotion:false,observedAt:start,validUntil:end}];
  assert.equal(summarizeDeals(rows,views,now).expiring.length,1);
  assert.equal(summarizeDeals(rows,views,new Date(end)).active,0);
});

test('manufacturer evidence is private, expires, never substitutes a stale SKU or sets Amazon stock',()=>{
  const result=review({market:{rows:[ref]}});
  assert.equal(result.summary.manufacturerInStock,1);
  assert.equal(result.catalogReview[0].currentRetailerOffer,false);
  assert.equal(result.catalogReview[0].amazonAvailability,'not_checked');
  assert.equal(review({market:{rows:[ref]},now:new Date(end)}).summary.manufacturerChecks,0);
  assert.equal(review({market:{rows:[{...ref,available:false}]}}).summary.manufacturerInStock,0);
  for (const bad of [{store:'Wrong brand'},{currency:'CAD'},{directCheck:false},{observedAt:end},{validUntil:'2027-01-01'},{price:0},{available:'yes'}]) {
    assert.equal(review({market:{rows:[{...ref,...bad}]}}).summary.manufacturerChecks,0);
  }
  assert.equal(review({market:{rows:[ref,ref]}}).summary.manufacturerChecks,0);
  const html=maintenanceBoard({...result,maintenance:result.summary,generatedAt:now.toISOString(),nextScheduledCheck:end,
    catalogReview:[{...result.catalogReview[0],model:'<script>alert(1)</script>'}]});
  assert.doesNotMatch(html,/<script>alert|amazon\.com|flowhomedev-20/);
  assert.match(html,/data-until="[^"]+" data-from="[^"]+" hidden/);
});

test('a missing variant or failed check is never a sale, price drop or stock change',()=>{
  const r={...ref,storeId:'example',variantId:1,handle:'example'};
  const before={checked:true,observedAt:start,references:[r],fingerprint:'stable'};
  const compare=references=>storeChanges(before,{...before,observedAt:end,references},'example').changes;
  assert.deepEqual(compare([]),[]);
  assert.deepEqual(compare([{...r,directCheck:false}]),[]);
  assert.deepEqual(compare([{...r,price:41}]),[{variantId:1,kind:'lower'}]);
  assert.deepEqual(compare([{...r,sku:'different',price:41}]),[{variantId:1,kind:'first_seen'}]);
  const changes={example:{changes:compare([{...r,available:false}])}};
  assert.equal(review({market:{rows:[{...r,available:false}]},changes}).catalogReview[0].manufacturer.change,'sold_out');
  assert.equal(review({market:{rows:[]},changes}).summary.storeChanges,0);
  before.references[0].available=false;
  assert.deepEqual(compare([{...r,available:true}]),[{variantId:1,kind:'back'}]);
});

test('ASIN checks require credentials and two opt-ins, use batches of ten and discard response content',async()=>{
  const ids=lookupIds(products);
  assert.equal(ids.length,27);
  assert.ok(!ids.includes('B08R8N3Q7C'));
  const calls=[];
  const factory=()=>({getItems:async batch=>{
    calls.push(batch.length);
    return {items:batch.map(asin=>({asin,title:'DO_NOT_RETAIN',price:123.45})),partialErrors:0};
  }});
  for (const denied of [{},{...env,AMAZON_DISCOVERY_APPROVED:'false'},{...env,AMAZON_CATALOG_CHECK_ENABLED:'false'},
    {...env,AMAZON_PARTNER_TAG:'other-20'},{...env,AMAZON_CREATORS_VERSION:'3.2'}]) {
    assert.notEqual(lookupAccess(denied),'ready');
    assert.equal((await checkIdentities(ids,denied,now,factory)).batches,0);
  }
  const audit=await checkIdentities(ids,env,now,factory);
  assert.deepEqual(calls,[10,10,7]);
  assert.equal(audit.status,'complete');
  assert.deepEqual(Object.keys(audit.results).sort(),ids);
  assert.doesNotMatch(JSON.stringify(audit),/test-only|DO_NOT_RETAIN|123\.45/);
  assert.equal(review({lookup:audit}).summary.identityMatches,1);
  assert.equal(review({lookup:audit,now:new Date(+now+86400000)}).summary.identityMatches,0);
});

test('a partial, unexpected or rate-limited response never implies availability',async()=>{
  const ids=lookupIds(products).slice(0,14);
  const run=getItems=>checkIdentities(ids,env,now,()=>({getItems}));
  const partial=await run(async ([asin])=>({items:[{asin},{asin}],partialErrors:1}));
  assert.equal(partial.status,'partial'); assert.equal(partial.results[ids[0]],'ambiguous');
  assert.equal(partial.results[ids[1]],'missing');
  const wrong=await run(async()=>({items:[{asin:'unrequested'}]}));
  assert.equal(wrong.results[ids[0]],'unavailable'); assert.equal(wrong.results.unrequested,undefined);
  const stopped=await run(async()=>{throw Object.assign(Error('SENSITIVE'),{status:429});});
  assert.equal(stopped.batches,1); assert.doesNotMatch(JSON.stringify(stopped),/SENSITIVE/);
});

test('daily job handles date boundaries and changed files offline without rewriting content or repeating checks',async t=>{
  const project=await mkdtemp(join(tmpdir(),'flowhome-maintenance-'));
  t.after(()=>rm(project,{recursive:true,force:true}));
  for(const dir of ['src/content/products','src/content/deals/nested','data']) await mkdir(join(project,dir),{recursive:true});
  const config=JSON.parse(await readFile('data/commerce-cycle.json','utf8'));
  config.sources=[]; config.switchBotCJ.enabled=false;
  await writeFile(join(project,'data/commerce-cycle.json'),JSON.stringify(config));
  const yaml=record=>Object.entries(record).map(([key,value])=>key+': '+value).join('\n');
  const productFile=join(project,'src/content/products/fixture.yaml'),dealFile=join(project,'src/content/deals/nested/sample.yml');
  const product=yaml({slug:p.slug,brand:p.brand,name:p.name,asin:p.asin,affiliateUrl:p.affiliateUrl});
  await writeFile(productFile,product); await writeFile(dealFile,yaml(deal));
  let calls=0;
  const run=options=>runCommerceCycle({project,amazonEnv:env,now,amazonClient:()=>({getItems:async ids=>{
    calls++;return {items:ids.map(asin=>({asin,title:'PRIVATE_BODY'}))};}}),...options});
  assert.equal((await run({network:false})).maintenance.identityMatches,0); assert.equal(calls,0);
  assert.equal((await run({})).maintenance.identityMatches,1); assert.equal(calls,1);
  assert.equal((await run({})).status,'not_due');
  const aged=await run({now:new Date(end)});
  assert.equal(aged.maintenance.expired,1); assert.equal(calls,1);
  await writeFile(dealFile,yaml({...deal,archived:true}));
  assert.equal((await run({now:new Date(end)})).maintenance.archived,1);
  assert.equal((await run({now:new Date(end),amazonEnv:{}})).maintenance.identityMatches,0);
  assert.equal(calls,1);
  assert.equal(await readFile(productFile,'utf8'),product);
  for(const name of ['state.json','report.json','mantenimiento.html','deal-report.json']){
    assert.doesNotMatch(await readFile(join(project,'reports/commerce',name),'utf8'),/PRIVATE_BODY|test-only/);
  }
});

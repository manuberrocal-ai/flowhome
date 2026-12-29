import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { once } from 'node:events';
import { readSwitchBotCJ, switchBotCatalog } from '../scripts/lib/switchbot-cj.mjs';
import { evaluateCatalog, publicCatalog } from '../scripts/lib/commerce-cycle-core.mjs';
import { marketReport } from '../scripts/lib/commerce-market.mjs';
import { runCommerceCycle } from '../scripts/commerce-cycle.mjs';
import { createPreview } from '../scripts/commerce-preview.mjs';
import { channelOffer, trackingHosts } from '../src/lib/switchbot-channel.ts';
import { switchBotChanges } from '../scripts/lib/switchbot-sync.mjs';
import { catalogPath } from '../scripts/switchbot-origin.mjs';

const json=async path=>JSON.parse(await readFile(path,'utf8'));
const initial=await json(new URL('../data/commerce-cycle.json',import.meta.url));
const registry=await json(new URL('../data/commerce-market.json',import.meta.url));
const now=new Date('2026-12-16T21:00:00Z');
const at=h=>new Date(+now+h*3600000).toISOString();
const env={FLOWHOME_CJ_SWITCHBOT_READ_APPROVED:'true',FLOWHOME_CJ_TOKEN:'fictional-only'};
function setup() {
  const config=structuredClone(initial);
  config.sources=[];
  const c=config.switchBotCJ;
  Object.assign(c,{enabled:true,publisherCompanyId:'111',websiteId:'222',approvedTrackingHosts:['www.example.test'],
    rightsEvidence:'dummy-rights',validUntil:at(48),commissionRate:0.06,
    commissionSource:'https://members.cj.com/example',commissionValidUntil:at(45),
    approved:c.templates.map((t,i)=>({slug:t.slug,productId:'test-'+i,editorialEvidence:'dummy-review',editorialConfidence:0.95,
      editorialCostUSD:1,role:'primary',validUntil:at(36)}))});
  const rows=c.templates.map((t,i)=>{
    const link='https://us.switch-bot.com/products/'+t.handle+'?variant='+t.variantId;
    return {id:'test-'+i,advertiserId:'5661292',adId:'333',brand:'SwitchBot',isDeleted:false,condition:'NEW',link,
      title:t.name,gtin:t.sku,targetCountry:'US',price:{amount:'69.99',currency:'USD'},lastUpdated:at(-1),availability:'IN_STOCK',
      linkCode:{clickUrl:'https://www.example.test/click-222-333?url='+encodeURIComponent(link)+'&cjsku=test-'+i}};
  });
  const references=c.templates.map(t=>({...t,variant:t.pack,catalogReference:t.slug,storeId:'switchbot',market:'US',currency:'USD',
    price:69.99,available:true,observedAt:at(-1),validUntil:at(23),directCheck:true}));
  return {config,c,rows,references};
}
const response=(rows,total=rows.length)=>new Response(JSON.stringify({data:{shoppingProducts:{count:rows.length,totalCount:total,resultList:rows}}}));
const mock=rows=>async()=>response(rows);
async function makeState({c,rows,references}) {
  return {switchBotCJ:await readSwitchBotCJ(c,now,env,mock(rows)),market:{references}};
}

test('CJ can never call the network without an active contract, property, explicit approval and server token',async()=>{
  let calls=0;
  const {c}=setup();
  for(const [config,runtime,reason] of [[{...c,enabled:false},env,'disabled'],[{...c,validUntil:at(0)},env,'approval_required'],
    [{...c,websiteId:'1")'},env,'approval_required'],[{...c,approvedTrackingHosts:[]},env,'approval_required'],
    [c,{...env,FLOWHOME_CJ_SWITCHBOT_READ_APPROVED:'false'},'approval_required'],[c,{...env,FLOWHOME_CJ_TOKEN:''},'credentials_required']]){
    assert.equal((await readSwitchBotCJ(config,now,runtime,()=>{calls++;})).status,reason);
  }
  assert.equal(calls,0);
});
test('read-only, paginated CJ feed is scoped to the joined US program and the reviewed property',async()=>{
  const {c,rows}=setup(); let offset=0;
  const feed=await readSwitchBotCJ(c,now,env,async(url,options)=>{
    assert.equal(url,'https://ads.api.cj.com/query'); assert.equal(options.redirect,'error');
    assert.equal(options.headers.Authorization,'Bearer fictional-only');
    const {query}=JSON.parse(options.body);
    // The live endpoint skipped one record when the initial offset was 1.
    for(const part of ['partnerStatus:JOINED','partnerIds:["5661292"]','companyId:"111"','currency:"USD"','pid:"222"','offset:'+offset+')']) assert.ok(query.includes(part));
    assert.doesNotMatch(query,/mutation|fictional-only/);
    return response([rows[offset++]],rows.length);
  });
  assert.equal(feed.status,'received'); assert.equal(feed.items.length,rows.length); assert.equal(offset,rows.length);
  assert.doesNotMatch(JSON.stringify(feed),/fictional-only/);
});
test('an incomplete, duplicate, oversized or failed feed never keeps partially parsed affiliate data',async()=>{
  const {c,rows}=setup();
  for(const fetcher of [async()=>response([],2),mock([rows[0],rows[0]]),async()=>response(rows,1100),
    async()=>{throw Error('fictional-only');},async()=>new Response('{"errors":[{"message":"fictional-only"}]}')]){
    const feed=await readSwitchBotCJ(c,now,env,fetcher);
    assert.deepEqual(feed,{status:'unavailable_or_invalid',items:[],fetched:0});
  }
});
test('incorrect store, campaign, destination, price, currency, market, condition and dates are rejected',async()=>{
  const {c,rows:[p]}=setup();
  for(const changes of [{advertiserId:'1'},{title:'<script>'},{isDeleted:true},{condition:'USED'},{targetCountry:'AR'},
    {price:{amount:'1',currency:'EUR'}},{price:{amount:'0',currency:'USD'}},{lastUpdated:at(-24)},{lastUpdated:at(1)},
    {expirationDate:at(-1)},{availability:'unknown'},{link:'https://example.test'}, {linkCode:null},
    {salePrice:p.price},{gtin:{malicious:true}},...['click-222-333','example.test','cjsku=test-0',String(c.templates[0].variantId)].map(s=>({linkCode:{clickUrl:p.linkCode.clickUrl.replace(s,'invalid')}}))]){
    const result=await readSwitchBotCJ(c,now,env,mock([{...p,...changes}]));
    assert.equal(result.rejected,1,JSON.stringify(changes));
  }
});
test('sale applies only within its exact interval, cannot outlive expiration and never implies a promotion or a sale',async()=>{
  const fixture=setup(); fixture.rows.length=1;
  const [row]=fixture.rows;
  Object.assign(row,{salePrice:{amount:51,currency:'USD'},salePriceEffectiveDateStart:at(-1),salePriceEffectiveDateEnd:at(1)});
  fixture.references[0].price=51;
  const state=await makeState(fixture);
  const [listing]=evaluateCatalog(state,fixture.config,now);
  assert.equal(listing.view.price,51); assert.equal(listing.state,'listed'); assert.equal(listing.view.promotion,undefined);
  assert.equal(listing.view.validUntil,at(1)); assert.equal(listing.view.pack,'1-Pack'); assert.equal(listing.view.affiliate,true);
  assert.equal(listing.grossCommissionUSD,3.06); assert.equal(listing.dailyNetUSD,null);
  assert.deepEqual(publicCatalog(state,fixture.config,new Date(at(1))).products,[]);
  const before=await readSwitchBotCJ(fixture.c,now,env,mock([{...row,salePriceEffectiveDateStart:at(0.5)}]));
  assert.equal(before.items[0].price,69.99); assert.equal(before.items[0].validUntil,at(0.5));
});
test('every listing needs its own up-to-date matching US variant, stock, package, review and CJ link',async()=>{
  const f=setup(); f.rows.length=1;
  const original=await makeState(f);
  const check=state=>publicCatalog(state,f.config,now).products.length;
  assert.equal(check(original),1);
  for(const changes of [{price:1},{available:false},{variantId:12},{sku:'wrong'},{variant:'2-Pack'},{handle:'wrong'},
    {directCheck:false},{catalogReference:'wrong'},{observedAt:at(-25)},{validUntil:at(0)}]){
    const copy=structuredClone(original); Object.assign(copy.market.references[0],changes);
    assert.equal(check(copy),0);
  }
  for(const changes of [{availability:'OUT_OF_STOCK'},{gtin:'12345678'},{availability:'PREORDER'}]){
    assert.equal(check(await makeState({...f,rows:[{...f.rows[0],...changes}]})),0);
  }
  f.c.approved=[]; assert.equal(check(original),0); assert.equal(check(await makeState(f)),0);
  f.c.enabled=false; assert.equal(check(original),0);
});
test('the recruiting estimate is never used as an agreed commission',async()=>{
  const f=setup(); f.c.commissionSource=null;
  const state=await makeState(f);
  const e=evaluateCatalog(state,f.config,now);
  assert.equal(e.length,f.rows.length); assert.ok(e.every(x=>x.grossCommissionUSD===null && !x.view.featured));
  const view=JSON.stringify(publicCatalog(state,f.config,now));
  assert.doesNotMatch(view,/fictional-only|members\.cj|dummy-review|dummy-rights|commissionRate|editorial|fingerprint/);
});
test('daily cycle uses the conservative application figure, updates the preview, then drops stock and purges withdrawn access',async t=>{
  const {config,rows}=setup();
  const project=await mkdtemp(join(tmpdir(),'fh-cj-'));
  t.after(()=>rm(project,{recursive:true,force:true}));
  await mkdir(join(project,'data')); await mkdir(join(project,'src/content/products'),{recursive:true});
  const store={...registry.stores.find(s=>s.id==='switchbot'),collection:null};
  await writeFile(join(project,'data/commerce-cycle.json'),JSON.stringify(config));
  await writeFile(join(project,'data/commerce-market.json'),JSON.stringify({...registry,stores:[store]}));
  const fetcher=async({kind,url})=>{
    if(kind==='store-policy') return 'User-agent: *\nDisallow: /cart';
    if(kind==='store-page') return '<link rel="canonical" href="'+url+'">Shopify.country = "US"; Shopify.currency = {"active":"USD"}';
    const t=store.tracked.find(t=>url.endsWith('/'+t.handle+'.js'));
    return JSON.stringify({title:t.handle,handle:t.handle,variants:[{id:t.variantId,sku:t.sku,title:t.variant,price:6999,available:true}]});
  };
  const options={project,now,fetcher,cjEnv:env,cjFetch:mock(rows)};
  const first=await runCommerceCycle(options);
  assert.equal(first.currentListings,rows.length,JSON.stringify(first.errors));
  const state=await json(join(project,'reports/commerce/state.json'));
  assert.doesNotMatch(JSON.stringify(state),/fictional-only/);
  const market=marketReport(state,config,now);
  assert.equal(market.rows[0].scenario,4.2); assert.equal(market.rows[0].plan.kind,'application');
  assert.equal((await runCommerceCycle(options)).status,'not_due');
  const preview=createPreview({project,now:()=>now}); preview.listen(0,'127.0.0.1'); await once(preview,'listening');
  t.after(()=>preview.close());
  const view=async()=> (await (await fetch('http://127.0.0.1:'+preview.address().port+'/__local/catalog')).json()).products;
  assert.equal((await view()).length,rows.length);
  rows[1].availability='OUT_OF_STOCK';
  await runCommerceCycle({...options,force:true});
  assert.equal((await view()).length,rows.length-1);
  await runCommerceCycle({...options,network:false,cjEnv:{}});
  assert.deepEqual(await view(),[]);
  const report=await json(join(project,'reports/commerce/report.json'));
  assert.equal(report.switchBotCJ.status,'approval_required');
  assert.deepEqual(report.switchBotCJ.candidates,[]);
});

test('only a reviewed, checksum-valid GTIN rule follows a new CJ SKU for the same store package',async()=>{
  const f=setup(), t=f.c.templates[0];
  const a={...f.c.approved[0],matchBy:'verified-gtin',gtin:t.sku,variantId:t.variantId,pack:t.pack};
  delete a.productId;
  f.c.approved=[a];
  f.rows.length=1;
  const p=f.rows[0];
  p.id='new-sku'; p.linkCode.clickUrl=p.linkCode.clickUrl.replace('test-0','new-sku');
  const check=async()=>switchBotCatalog(await makeState(f),f.c,now);
  assert.equal((await check()).offers.length,1);
  for(const changes of [{variantId:0},{pack:'different'},{gtin:'000000000000'},{productId:'other'}]) {
    f.c.approved=[{...a,...changes}];
    assert.equal((await check()).offers.length,0);
  }
  f.c.approved=[a]; p.gtin=null; assert.equal((await check()).offers.length,0);
  p.gtin=t.sku;
  f.c.approved=[];
  const pending=await check();
  assert.deepEqual(pending.checks[0],{slug:t.slug,reason:'review_required',candidateId:'new-sku',gtinMatch:true});
  assert.equal(pending.offers.length,0);
  f.c.approved=[a];
  const dup=setup().rows[1]; dup.gtin=t.sku; f.rows.push(dup);
  assert.equal((await check()).offers.length,0);
});

test('disabled, missing and partial observations never produce invented price or stock changes',()=>{
  const {references}=setup();
  const before={checked:true,fingerprint:'sample',observedAt:at(-4),references};
  const after=structuredClone(before); after.observedAt=at(0);
  after.references[0].price-=2; after.references[1].available=false;
  after.references[2].price+=1; after.references[3].variantId=15;
  after.references.pop();
  assert.deepEqual(switchBotChanges(before,after).changes.map(i=>i.kind),['lower','sold_out','higher','first_seen']);
  assert.deepEqual(switchBotChanges({...after,observedAt:at(-1)},{...before,observedAt:at(1)}).changes.map(i=>i.kind).slice(0,2),['higher','back']);
  for(const prior of [undefined,{...before,fingerprint:'old'},{...before,issues:[{source:'switchbot'}]}])
    assert.deepEqual(switchBotChanges(prior,after).changes,[]);
  assert.deepEqual(switchBotChanges(before,{...after,references:[]}).changes,[]);
});

test('only expected CJ error codes survive, with no credentials or raw messages in diagnostics',async()=>{
  const {c}=setup();
  for(const status of [401,403,429,500]) {
    const feed=await readSwitchBotCJ(c,now,env,async()=>new Response('fictional-only',{status}));
    assert.equal(feed.status,status===500?'unavailable_or_invalid':'cj_http_'+status);
    assert.doesNotMatch(JSON.stringify(feed),/fictional-only/);
  }
});

test('public runtime route has a separate gate and updates in place without publishing local research',async t=>{
  const {config,c,rows}=setup();
  const root=await mkdtemp(join(tmpdir(),'fh-source-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  await mkdir(join(root,'data')); await mkdir(join(root,'src/content/products'),{recursive:true});
  const store={...registry.stores[0],collection:null};
  const selected=c.templates[0];
  const save=()=>writeFile(join(root,'data/commerce-cycle.json'),JSON.stringify(config));
  await save();
  await writeFile(join(root,'data/commerce-market.json'),JSON.stringify({...registry,stores:[store]}));
  await writeFile(join(root,'src/content/products/hub.yaml'),'slug: '+selected.slug+'\nname: Hub\nmodel: '+selected.model+'\nbrand: SwitchBot\n');
  let clock=now, stock=true, cents=6999;
  const fetcher=async({kind,url})=>{
    if(kind==='store-policy') return 'User-agent: *\nDisallow: /cart';
    if(kind==='store-page') return '<link rel="canonical" href="'+url+'">Shopify.country = "US"; Shopify.currency = {"active":"USD"}';
    const item=store.tracked.find(r=>url.endsWith('/'+r.handle+'.js'));
    const first=item.variantId===selected.variantId;
    return JSON.stringify({title:item.handle,handle:item.handle,variants:[{id:item.variantId,sku:item.sku,title:item.variant,price:first?cents:6999,available:!first||stock}]});
  };
  const run=(cjFetch=mock(rows))=>runCommerceCycle({project:root,now:clock,force:true,fetcher,cjEnv:env,cjFetch});
  await run();
  const preview=createPreview({project:root,now:()=>clock,switchBotPreview:true});
  preview.listen(0,'127.0.0.1'); await once(preview,'listening');t.after(()=>preview.close());
  const url='http://127.0.0.1:'+preview.address().port+catalogPath;
  const read=async()=>{
    const res=await fetch(url);
    assert.equal(res.status,200); assert.match(res.headers.get('cache-control'),/no-store/);
    const data=await res.json();
    assert.doesNotMatch(JSON.stringify(data),/fictional-only|members\.cj|dummy|commission|editorial|fingerprint|switchBotPreview|private|candidates|"costs|publisherCompanyId/i);
    return data;
  };
  assert.deepEqual((await read()).products,[]);
  assert.equal((await fetch(url+'?debug=true')).status,404);
  c.deliveryEnabled=true; await save(); await run();
  const first=await read();
  assert.equal(first.products.length,rows.length);
  assert.ok(first.products.every(p=>channelOffer(p,trackingHosts('www.example.test'))));
  assert.ok(!channelOffer(first.products[0],trackingHosts('www.example.test,https://other.test')));
  const sample=first.products[0];
  for(const changes of [{slug:'switchbot-unknown'},{sourceUrl:'https://outside.test'},{url:sample.url+'&extra=1'},
    {url:sample.url.replace('example.test','example.test.evil')},{url:sample.url.replace('switch-bot','other')}])
    assert.equal(channelOffer({...sample,...changes},c.approvedTrackingHosts),false);
  const find=data=>data.products.find(p=>p.slug===selected.slug);
  assert.equal(find(first).price,69.99);
  cents=5100; await run(); assert.equal(find(await read()),undefined);
  rows[0].price.amount='51.0000'; await run(); assert.equal(find(await read()).price,51);
  stock=false; await run(); assert.deepEqual((await read()).unavailable,[]);
  rows[0].availability='OUT_OF_STOCK'; await run();
  const sold=await read(); assert.equal(find(sold),undefined);
  assert.equal(sold.unavailable[0].available,false);
  assert.doesNotMatch(JSON.stringify(sold.unavailable),/price|url|https/i);
  rows[0].availability='BACKORDER';await run();assert.deepEqual((await read()).unavailable,[]);
  stock=true;rows[0].availability='IN_STOCK';await run();
  assert.equal(find(await read()).price,51);
  clock=new Date(at(23));assert.deepEqual((await read()).products,[]);
  clock=now;
  await run(async()=>new Response('fixture',{status:403}));
  assert.deepEqual((await read()).products,[]);
  await run(); c.enabled=false; await save();
  assert.deepEqual((await read()).products,[]);
});

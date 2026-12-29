import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {checkStoreHeaders,runCommerceCycle} from '../scripts/commerce-cycle.mjs';
import {loadSources,validateSources,collectSources,readProductOffer,readShopOffer,sourceReport,checkMonitor} from '../scripts/lib/catalog-sources.mjs';
import {catalogCare} from '../scripts/lib/catalog-care.mjs';
import {publicCatalog} from '../scripts/lib/commerce-cycle-core.mjs';
import {readProducts} from '../scripts/lib/content-utils.mjs';
import {commerceStatus} from '../scripts/lib/commerce-watch.mjs';

const at=new Date('2026-12-17T15:00:00Z');
const registry=await loadSources('.');
const catalog=readProducts();
const source=slug=>registry.records.find(s=>s.slug===slug);
const bulb=source('philips-hue-white-color-starter-kit');
const echo=source('echo-dot-5th-gen');
const c120=registry.records.filter(s=>s.slug==='tapo-c120-security-camera');
const google=source('google-nest-hub-2nd-gen');
const tag=s=>'<link rel="canonical" href="'+s.url+'">';
const ld=obj=>'<script type="application/ld+json">'+JSON.stringify(obj)+'</script>';
const offer={price:20.50,priceCurrency:'USD','@type':'Offer',availability:'https://schema.org/InStock'};
const chip=(s,patch={},fields={})=>({'@type':'Product',name:'Test product',url:s.url,...s.identity,
  offers:{...offer,url:s.url,...patch},...fields});
const body=(s,patch={},fields={})=>tag(s)+ld(chip(s,patch,fields))+'Current price is $20.50';
const small=(...records)=>({schemaVersion:1,reviews:{},records});
const policy='User-agent: *\nDisallow: /private';
const base=JSON.parse(await readFile('data/commerce-cycle.json','utf8'));

test('reviewed mapping covers the remaining 21 records and accepts only pinned public origins',()=>{
  assert.equal(new Set(registry.records.map(r=>r.slug)).size,21);
  assert.equal(c120.length,2);
  for(const s of registry.records)assert.ok(catalog.some(p=>p.slug===s.slug && p.asin===s.asin && p.model===s.model && p.brand===s.brand));
  for(const url of ['https://www.amazon.com/dp/B000000000','http://www.philips-hue.com/en-us/p/1',bulb.url+'?x=y',bulb.url+'#frag',
    bulb.url.replace('https://','https://user@'),bulb.url.replace('.com/','.com:7777/')]){
    assert.throws(()=>validateSources(small({...bulb,url})));
  }
  assert.throws(()=>validateSources(small(google,{...google,url:google.url+'/different'})));
  assert.throws(()=>validateSources(small(bulb,bulb)));
  assert.throws(()=>validateSources(small({...bulb,identity:{}})));
});

test('structured retail observations require exact identity, visible price, one new offer and an unexpired USD stock signal',()=>{
  const fresh=html=>readProductOffer(bulb,html,at);
  assert.equal(fresh(body(bulb)).price,20.50);
  assert.equal(fresh(body(bulb,{availability:'http://schema.org/OutOfStock'})).available,false);
  assert.equal(fresh(body(bulb,{priceValidUntil:'2026-12-18'})).validUntil,'2026-12-18T00:00:00.000Z');
  for (const patch of [{price:0},{price:20.51},{price:'20.501'},{priceCurrency:'CAD'},{availability:'https://schema.org/PreOrder'},
    {availability:undefined},{priceValidUntil:'2026-12-17'},{priceValidUntil:'2027-02-29'},{priceValidUntil:'invalid'},
    {url:'https://example.test'},{itemCondition:'https://schema.org/UsedCondition'}]) assert.throws(()=>fresh(body(bulb,patch)));
  for(const fields of [{gtin12:'other'},{name:'Refurbished device'},{productID:'1'},{brand:'Other'},{offers:[offer,offer]}]){
    assert.throws(()=>fresh(body(bulb,{},fields)));
  }
  assert.throws(()=>fresh(body(bulb)+ld(chip(bulb))));
  assert.throws(()=>fresh(body(bulb).replace(tag(bulb),tag(echo))));
  assert.throws(()=>fresh(body(bulb).replace('Current price is $20.50','$21.00')));
  assert.throws(()=>fresh(body(bulb)+ld(null).replace('null','{')));
});

test('delivery unavailable is separate from store pickup and a different seller cannot replace the reviewed seller',()=>{
  const page=tag(echo)+ld(chip(echo,{seller:{name:'Staples'},availability:'http://schema.org/OutOfStock'}))+
    'Final price is $20.50 Out of stock for delivery Pickup in store';
  assert.equal(readProductOffer(echo,page,at).available,false);
  assert.throws(()=>readProductOffer(echo,page.replace('Out of stock for delivery',''),at));
  assert.throws(()=>readProductOffer(echo,page.replace('Staples','Alternate seller'),at));
  assert.throws(()=>readProductOffer(echo,page.replace('OutOfStock','InStock'),at));
});

test('Shopify requires the precise variant and keeps a non-US storefront separate even for a US package',()=>{
  const ring=source('amazon-smart-thermostat'), meross=source('meross-smart-garage-door-opener');
  const html=(s,c)=>tag(s)+' Shopify.country = "'+c+'"; Shopify.currency = {"active":"USD"};';
  const data=s=>({title:s.identity.title,handle:s.url.split('/').pop(),variants:[{id:s.identity.variantId,sku:s.identity.sku,
    title:s.identity.variant,available:true,price:2050}]});
  assert.equal(readShopOffer(ring,html(ring,'US'),data(ring),at).market,'US');
  assert.throws(()=>readShopOffer(ring,html(ring,'AR'),data(ring),at));
  const wrong=data(ring); wrong.variants[0].id++;
  assert.throws(()=>readShopOffer(ring,html(ring,'US'),wrong,at));
  const verify=html(meross,'AR')+ld(chip(meross,{url:meross.url+'?variant='+meross.identity.variantId}));
  assert.equal(readShopOffer(meross,verify,data(meross),at).market,'AR');
  assert.throws(()=>readShopOffer(meross,verify.replace('20.5','20.7'),data(meross),at));
});

test('stores for the same device retain independent statuses and never enter the public or commission pipeline',async()=>{
  const [a,b]=c120;
  const fetcher=async s=>s.kind==='store-policy'?policy:s.url===a.url?
    body(a,{shippingDetails:{shippingDestination:{addressCountry:'US'}}})+' USD Availability: In Stock':
    body(b,{seller:{name:'PCNation'},availability:'https://schema.org/OutOfStock'})+' MFG# TAPO C120 Out of Stock $20.50';
  const selected=small(a,b);
  const snapshot=await collectSources(selected,catalog,{},at,fetcher);
  const sources=sourceReport(selected,snapshot,catalog,at);
  assert.deepEqual(sources.rows.map(r=>r.available),[true,false]);
  const care=catalogCare({catalog,deals:[],market:{rows:[]},views:[],sources,now:at});
  assert.equal(care.summary.usCoverage,1); assert.equal(care.summary.usAvailable,1);
  assert.equal(care.catalogReview.find(x=>x.slug===a.slug).currentRetailerOffer,false);
  assert.equal(sourceReport(selected,snapshot,catalog,new Date(+at+86400000)).rows.length,0);
  assert.equal(sourceReport(selected,snapshot,catalog,new Date(+at-1)).rows.length,0);
  assert.equal(sourceReport(selected,snapshot,catalog.map(p=>({...p,model:'different'})),at).rows.length,0);
  assert.equal(sourceReport(small({...a,pack:'changed'}),snapshot,catalog,at).rows.length,0);
  assert.deepEqual(publicCatalog({retailSources:snapshot},base,at).products,[]);
});

test('no old values survive a failing read, a policy denial, or withdrawal. A stock change requires two successful reads',async()=>{
  const def=small(bulb);
  const run=(fn,prev,t=at)=>collectSources(def,catalog,{},t,fn,prev);
  const before=await run(async s=>s.kind==='store-policy'?policy:body(bulb));
  const later=new Date(+at+3600000);
  const sold=await run(async s=>s.kind==='store-policy'?policy:body(bulb,{availability:'http://schema.org/OutOfStock'}),before,later);
  assert.equal(sold.entries[0].change,'sold_out');
  let requests=0;
  const deny=await run(async()=>{requests++;return 'User-agent: *\nDisallow: /';},before,later);
  assert.equal(requests,1); assert.equal(deny.entries[0].status,'policy');
  const failure=await run(async()=>{throw Error('PRIVATE_RESPONSE');},before,later);
  assert.doesNotMatch(JSON.stringify(failure),/PRIVATE_RESPONSE|20.5|sold_out/);
  assert.equal(sourceReport(def,failure,catalog,later).rows.length,0);
  assert.equal(sourceReport(small(),before,catalog,later).rows.length,0);
});

test('monitor rejects a substitute model, ignores other origins and never auto-enables a newly matched URL',async()=>{
  const aq=source('aqara-hub-m2');
  const xml=urls=>'<urlset>'+urls.map(u=>'<loc>'+u+'</loc>').join('')+'</urlset>';
  const index=xml(['https://us.aqara.com/sitemap_products_1.xml?from=1&amp;to=10','https://other.test/sitemap_products_1.xml']);
  for(const [path,wanted] of [['hub-m200','no_match'],['hub-m2','review_candidate']]){
    const result=await checkMonitor(aq,index,async url=>{
      assert.equal(url,'https://us.aqara.com/sitemap_products_1.xml?from=1&to=10');
      return xml(['https://us.aqara.com/products/'+path]);
    },at);
    assert.equal(result.status,wanted); assert.equal(result.price,undefined);
  }
  await assert.rejects(checkMonitor(aq,xml(['https://not-allowed.test/sitemap_products_1.xml']),async()=>'',at));
});

test('a different Govee length is a monitored absence, with no invented price or stock',async()=>{
  const s=source('govee-rgbic-led-strip-lights');
  const group={'@type':'ProductGroup',brand:s.brand,url:s.url,hasVariant:[{sku:'H617F1D1',name:'100ft'}]};
  const def=small(s);
  const result=await collectSources(def,catalog,{},at,async f=>f.kind==='store-policy'?policy:tag(s)+ld(group));
  const report=sourceReport(def,result,catalog,at);
  assert.equal(report.checks[0].status,'variant_not_listed');
  assert.equal(report.rows.length,0); assert.equal(report.checks[0].price,undefined);
  assert.equal(sourceReport(def,result,catalog,new Date(+at+86400000)).checks.length,0);
});

test('base prices stay separate from stock even if a buy button is present',async()=>{
  const text=tag(google)+' Nest Hub (2nd gen) Menu Nest Hub (2nd gen) $99.99 Buy Sleep Sensing $99.99 Add to cart';
  const def=small(google);
  const snapshot=await collectSources(def,catalog,{},at,async s=>s.kind==='store-policy'?policy:text);
  const sources=sourceReport(def,snapshot,catalog,at);
  assert.equal(sources.rows.length,0); assert.equal(sources.checks[0].price,99.99);
  assert.equal(sources.checks[0].available,undefined);
  await assert.rejects(checkMonitor(google,text.replace('$99.99','$89.99'),null,at));
  assert.equal(sourceReport(def,snapshot,catalog,new Date(+at+86400000)).checks.length,0);
});

test('a revalidated policy can specify a longer cache, never a product price',()=>{
  const check=(kind,age,cache)=>checkStoreHeaders(kind,new Headers({date:at.toUTCString(),age,'cache-control':cache}),+at+999);
  check('store-policy',0,'max-age=0');
  check('store-policy',5600,'max-age=43200');
  for(const kind of ['store-page','store-json','store-index'])assert.throws(()=>check(kind,5600,'max-age=43200'),/old_store/);
  for(const age of [86401,-1,'bad'])assert.throws(()=>check('store-policy',age,'max-age=100000'),/old_store/);
  assert.throws(()=>check('store-policy',5600,'no-cache,max-age=43200'),/old_store/);
});

test('isolated local job skips duplicate reads, survives offline, and expires without publishing',async t=>{
  const project=await mkdtemp(join(tmpdir(),'fh-sources-'));
  t.after(()=>rm(project,{recursive:true,force:true}));
  for(const path of ['data','src/content/products'])await mkdir(join(project,path),{recursive:true});
  await writeFile(join(project,'data/commerce-cycle.json'),JSON.stringify({...base,sources:[],commercialSources:[],approvedProducts:[]}));
  await writeFile(join(project,'data/catalog-sources.json'),JSON.stringify(small(bulb)));
  const product=catalog.find(x=>x.slug===bulb.slug);
  await writeFile(join(project,product.file),await readFile(product.file));
  let reads=0;
  const run=(now,network)=>runCommerceCycle({project,now,network,amazonEnv:{},cjEnv:{},fetcher:async s=>{
    reads++;return s.kind==='store-policy'?policy:body(bulb);
  }});
  assert.equal((await run(at,false)).maintenance.usCoverage,0);
  assert.equal((await run(at,true)).maintenance.usCoverage,1);
  assert.equal((await run(at,true)).status,'not_due');
  assert.equal(reads,2);
  const status=await commerceStatus(project,at);
  assert.equal(status.activeListings,0); assert.equal(status.maintenance.usCoverage,1);
  assert.equal((await run(new Date(+at+86400000),false)).maintenance.usCoverage,0);
  assert.equal(reads,2);
  assert.equal(await readFile(join(project,product.file),'utf8'),await readFile(product.file,'utf8'));
});

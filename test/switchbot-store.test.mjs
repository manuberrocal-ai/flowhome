import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { digest, productKey, publicCatalog } from '../scripts/lib/commerce-cycle-core.mjs';
import { checkProductLinks } from '../scripts/lib/cj-windows.mjs';
import { confirmedSwitchBotOffer, storeProof } from '../scripts/lib/commerce-market.mjs';
import { switchBotStore } from '../scripts/lib/switchbot-store.mjs';
import { switchBotDelivery } from '../scripts/lib/switchbot-sync.mjs';
import { isSwitchBotDestination } from '../src/lib/cj-switchbot-link.ts';

const read=async name=>JSON.parse(await readFile(new URL('../data/'+name+'.json',import.meta.url),'utf8'));
const config=await read('commerce-cycle');
const registry=await read('commerce-market');
const profiles=await read('market-preview');
const fixed=registry.stores.find(s=>s.id==='switchbot').tracked;
config.localProductLinks='local-test';
config.switchBotCJ.websiteId='123456';
const now=new Date('2026-12-19T10:07:00.000Z');
const at=offset=>new Date(+now+offset*3600000).toISOString();
const base='https://www.tkqlhce.com/click-123456-15037301-1765904904000';
const creative={adId:'15037301',advertiser:'5661292',relationship:'joined',deep:'true',linkType:'Text Link',
  name:'SwitchBot Homepage',destination:'https://switchbot.vip/3hCWwVY',click:base,promotion:'N/A',coupon:'',start:'',end:'',countries:'null'};
const check=async (rows,patch={})=>checkProductLinks(op=>{
  assert.equal(op,'product-links');
  return {status:'links',total:rows.length,returned:rows.length,rows,...patch};
},config.switchBotCJ,config.localProductLinks,now);
const grant=await check([{...creative,adId:'15310710',promotion:'Coupon'},creative]);
function fixture() {
  const refs=fixed.map(t=>{
    const r={...t,name:t.handle,store:'SwitchBot',storeId:'switchbot',market:'US',directCheck:true,
      available:true,price:42.25,currency:'USD',observedAt:at(0),validUntil:at(24),
      url:'https://us.switch-bot.com/products/'+t.handle+'?variant='+t.variantId};
    return {...r,storeProof:storeProof(r)};
  });
  return {cjAccount:{status:'joined',checkedAt:at(0),productLinks:{...grant},freshRecords:0},
    catalogIdentities:Object.fromEntries(config.switchBotCJ.templates.filter(t=>!t.previewCard).map(t=>[t.slug,productKey('SwitchBot',t.model)])),
    market:{checked:true,observedAt:at(0),references:refs,fingerprint:digest(registry)}};
}
const project=(s=fixture(),time=now,c=config)=>switchBotStore(s,c,registry,profiles,time);

test('CJ permits only the exact joined SwitchBot evergreen creative with the FLOWHOME property and deep-link permission',async()=>{
  assert.equal(grant.status,'ready');
  for(const change of [{click:base+'?url=other'},{click:base.replace('123456','123457')},
    {click:base.replace('tkqlhce','invalid')},{deep:'false'},{adId:'15310710'},{advertiser:'111'},
    {destination:'https://invalid.test/'},{countries:'JP'},{relationship:'pending'},{coupon:'SALE'},{end:'2027'},{promotion:'Coupon'}]){
    const result=await check([{...creative,...change}]);
    assert.deepEqual(result,{status:'unconfirmed'});
  }
  for(const result of [await check([]),await check([creative,creative]),await check([creative],{total:2})])assert.equal(result.status,'unconfirmed');
});
test('Direct US page and the variant must agree on SKU, price, seller, currency, condition and immediate availability',()=>{
  const [row]=fixture().market.references;
  const offer={'@type':'Offer',url:row.url,sku:row.sku,price:'42.25',priceCurrency:'USD',name:row.variant,
    seller:{name:'SwitchBot US'},itemCondition:'http://schema.org/NewCondition',availability:'https://schema.org/InStock'};
  const page=offers=>'<script type="application/ld+json">'+JSON.stringify({'@type':'Product',offers})+'</script>';
  assert.ok(confirmedSwitchBotOffer(page([offer]),row,now));
  assert.ok(confirmedSwitchBotOffer(page({...offer,availability:'https://schema.org/OutOfStock'}),{...row,available:false},now));
  for(const change of [{price:'41.99'},{sku:'other'},{name:'4-Pack'},{priceCurrency:'EUR'},{url:row.url+'7'},
    {availability:'https://schema.org/PreOrder'},{itemCondition:'Used'},{seller:null},{priceValidUntil:'2025-01-01'}]){
    assert.equal(confirmedSwitchBotOffer(page([{...offer,...change}]),row,now),false);
  }
  assert.equal(confirmedSwitchBotOffer(page([offer,offer]),row,now),false);
  assert.equal(confirmedSwitchBotOffer('missing',row,now),false);
});
test('All exact packages keep the issued CJ path with one encoded destination and no stale CJ product data',()=>{
  const state=fixture();
  const {products}=project(state);
  assert.equal(products.length,21);
  assert.equal(new Set(products.map(p=>p.url)).size,21);
  assert.equal(new Set(products.map(p=>p.slug)).size,21);
  assert.equal(products.find(p=>p.slug==='switchbot-keypad').sourceUrl,'https://us.switch-bot.com/products/switchbot-keypad-touch?variant=43240396652777');
  assert.equal(products.find(p=>p.slug==='switchbot-keypad-touch').sourceUrl,'https://us.switch-bot.com/products/switchbot-keypad-touch?variant=43240396685545');
  for(const p of products) {
    assert.equal(p.url,base+'?sid=fh8-'+new URL(p.sourceUrl).searchParams.get('variant')+'&url='+encodeURIComponent(p.sourceUrl));
    assert.ok(!isSwitchBotDestination(p.slug,p.sourceUrl,p.url.replace('fh8-','fh8-2'),true));
    assert.equal(p.price,42.25);
    assert.equal(p.featured,false);
    assert.ok(isSwitchBotDestination(p.slug,p.sourceUrl,p.url));
    assert.ok(!isSwitchBotDestination(p.slug,p.sourceUrl,p.url+'&url=https://example.com'));
    assert.ok(!isSwitchBotDestination(p.slug,p.sourceUrl,p.url+'7'));
  }
  assert.deepEqual(publicCatalog(state,config,now).products,[]);
  assert.deepEqual(switchBotDelivery(state,config,registry,now).products,[]);
  assert.doesNotMatch(JSON.stringify(products),/local-test|storeProof|credentials|commissionRate|publisherCompanyId/);
});
test('Store change updates price without changing CJ attribution. Sold out removes both and restoration uses new data',()=>{
  const s=fixture(), r=s.market.references[0];
  const first=project(s).products[0];
  r.price=31.49;
  assert.equal(project(s).products.length,fixed.length-1);
  r.storeProof=storeProof(r);
  const next=project(s).products[0];
  assert.equal(next.price,31.49);
  assert.equal(next.url,first.url);
  r.available=false;
  r.storeProof=storeProof(r);
  const out=project(s);
  assert.equal(out.products.length,fixed.length-1);
  assert.equal(out.unavailable[0].slug,first.slug);
  assert.ok(!('price' in out.unavailable[0]) && !('url' in out.unavailable[0]));
  r.available=true;
  r.storeProof=storeProof(r);
  assert.deepEqual(project(s).products[0],next);
});
test('Revocation, stale data, mixed cycles, duplicate identities and withdrawn permissions suppress CTAs',()=>{
  assert.equal(project(fixture(),new Date(at(24))).products.length,0);
  assert.equal(project(fixture(),new Date(at(-1))).products.length,0);
  assert.equal(project(fixture(),now,{...config,localProductLinks:undefined}).products.length,0);
  for(const patch of [{status:'not_confirmed'},{checkedAt:at(-1)},{productLinks:null},
    {productLinks:{...grant,base:base.replace('123456','777')}},{productLinks:{...grant,binding:'changed'}}]){
    const s=fixture(); Object.assign(s.cjAccount,patch);
    assert.deepEqual(project(s).products,[]);
  }
  const s=fixture();
  s.market.references.push(s.market.references[0]);
  assert.equal(project(s).products.length,fixed.length-1);
  s.market.fingerprint='changed';
  assert.equal(project(s).products.length,0);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {reportingPeriod,readSales,reconcile,perHundred,gaUsers} from '../scripts/lib/cj-earnings.mjs';
import {activeTerms,readPrices} from '../scripts/lib/cj-live.mjs';
import {projectCJ} from '../scripts/lib/cj-projection.mjs';
import {reportText} from '../scripts/lib/cj-report.mjs';
import {digest} from '../scripts/lib/commerce-cycle-core.mjs';
import registry from '../data/commerce-market.json' with {type:'json'};
import profiles from '../data/market-preview.json' with {type:'json'};
import cycle from '../data/commerce-cycle.json' with {type:'json'};

const now=new Date('2026-12-20T19:00:00Z'),at=h=>new Date(+now+h*3600000).toISOString();
const tracked=registry.stores.find(s=>s.id==='switchbot').tracked;
const combo=tracked.find(t=>t.handle==='switchbot-k10-pro-combo'),shade=tracked.find(t=>t.handle==='switchbot-roller-shade');
const cj={...cycle.switchBotCJ,publisherCompanyId:'111',websiteId:'222'};
const binding=digest('testing');
const config={...cycle,switchBotCJ:cj,localProductLinks:binding};
const period=reportingPeriod(now);
const v={source:'ga4.totalUsers',zone:'America/Argentina/Buenos_Aires',host:'flowhome.dev',...period,count:125,complete:true};
const sale={commissionId:'1001',originalActionId:'1001',original:true,publisherId:'111',advertiserId:'5661292',websiteId:'222',
  aid:'15037301',shopperId:'fh8-'+combo.variantId,actionType:'item_sale',actionStatus:'closed',postingDate:at(-51),pubCommissionAmountUsd:'10.115',
  items:[{sku:combo.sku,quantity:'1'}]};
const summary=rows=>reconcile(rows,cj,tracked);

test('GA4 calendar aligns to Argentina including the UTC date rollover',()=>{
  assert.deepEqual(period,{from:'2026-11-22',through:'2026-12-19',since:'2026-11-22T03:00:00Z',before:'2026-12-20T03:00:00Z'});
  assert.equal(reportingPeriod(new Date('2026-12-20T02:59:59Z')).through,'2026-12-18');
  assert.equal(reportingPeriod(now,28).before,period.since);
});
test('signed corrections, duplicate and late records, site and pending status stay separate',()=>{
  const credit={...sale,commissionId:'1002',original:false,pubCommissionAmountUsd:'-2.115'};
  const pending={...sale,commissionId:'2001',originalActionId:'2001',actionStatus:'new',pubCommissionAmountUsd:'11.000'};
  const result=summary([sale,sale,credit,pending,{...sale,commissionId:'3001',websiteId:'333'}]);
  assert.equal(result.firmUSD,8);
  assert.equal(result.pendingUSD,11);
  assert.equal(result.otherSites,1);
  assert.equal(result.originals,2);
  assert.equal(result.paidUSD,null);
  assert.equal(perHundred(result,v,period),6.4);
  assert.equal(summary([credit]).firmUSD,-2.115);
  assert.equal(summary([credit]).priorAdjustments,1);
  assert.equal(summary([sale,{...credit,pubCommissionAmountUsd:'-10.115'}]).cancelled,1);
  assert.equal(summary([sale,{...credit,actionStatus:'extended'}]).firmUSD,0);
  assert.throws(()=>summary([sale,{...sale,actionStatus:'locked'}]));
  for(const invalid of [{publisherId:'1234'},{advertiserId:'12'},{pubCommissionAmountUsd:'1e3'},{actionStatus:'PAID'}])
    assert.throws(()=>summary([{...sale,...invalid}]));
});
test('PID credits stay distinct from creative, entry SKU and purchased SKU attribution',()=>{
  const r=summary([{...sale,items:[{sku:shade.sku,quantity:1}]}]);
  assert.equal(r.verifiedLinks,1);
  assert.equal(r.differentProduct,1);
  assert.equal(r.unknownSKU,0);
  const s=summary([{...sale,aid:'15735830',shopperId:'anything',items:[]}]);
  assert.equal(s.unmatchedLinks,1);assert.equal(s.firmUSD,10.115);
  assert.equal(s.unknownSKU,1);
  assert.equal(perHundred(summary([{...sale,websiteId:null}]),v,period),null);
  assert.doesNotMatch(JSON.stringify(s),/shopperId|commissionId|anything/);
});
test('partial or duplicated pages and exclusive end dates cannot invent complete sales',async()=>{
  const call=async (...args)=>({publisherCommissions:{count:1,records:[sale],payloadComplete:!!args[3],maxCommissionId:'1001'}});
  const sent=[];
  assert.equal((await readSales((...args)=>{sent.push(args);return call(...args);},period)).length,1);
  assert.deepEqual(sent,[['sales',period.since,period.before],['sales',period.since,period.before,'1001']]);
  await assert.rejects(readSales(()=>call(),period));
  await assert.rejects(readSales(async()=>({publisherCommissions:{count:0,records:[sale],payloadComplete:true}}),period));
  await assert.rejects(readSales(call,{...period,before:sale.postingDate}));
});
test('one GA4 aggregate, no session proxy or division by zero, thresholded data rejected',async()=>{
  const sales=summary([]);
  assert.equal(perHundred(sales,v,period),0);
  for(const diff of [{count:0},{count:null},{host:'example.org'},{zone:'UTC'},{from:'2026-10-22'},{complete:false},{source:'sessions'}])
    assert.equal(perHundred(sales,{...v,...diff},period),null);
  const env={FLOWHOME_GA4_ACCESS_TOKEN:'test',FLOWHOME_GA4_PROPERTY_ID:'444'};
  const req=meta=>async (url,opt)=>{
    assert.equal(url,'https://analyticsdata.googleapis.com/v1beta/properties/444:runReport');
    assert.equal(opt.redirect,'error');
    const query=JSON.parse(opt.body);
    assert.equal(query.dimensions,undefined);
    assert.equal(query.dimensionFilter.filter.stringFilter.value,'flowhome.dev');
    return Response.json({metadata:{timeZone:v.zone,...meta},rowCount:1,metricHeaders:[{name:'totalUsers'}],rows:[{metricValues:[{value:'125'}]}]});
  };
  assert.equal((await gaUsers(period,env,req({}))).count,125);
  await assert.rejects(gaUsers(period,env,req({subjectToThresholding:true})));
  await assert.rejects(gaUsers(period,env,req({timeZone:'UTC'})));
  assert.equal(await gaUsers(period,{},req({})),null);
});

const termsClient=async(op,id)=>{
  if(op==='items')return {itemList:{id,items:{nextPage:null,records:[{sku:id==='56180'?combo.sku:shade.sku}]}}};
  const rule=(id,value)=>({situation:null,itemList:id?{id}:null,promotionalProperties:[],isViewThrough:false,rate:{type:'PERCENT',value,currency:null}});
  const action={actionTracker:{type:'item_sale'},referralPeriod:7,performanceIncentives:[],commissions:[rule(null,6),rule('56180',15),rule('60802',10)]};
  return {publisher:{contracts:{totalCount:1,count:1,resultList:[{status:'ACTIVE',advertiserId:'5661292',startTime:at(-72),endTime:null,programTerms:{actionTerms:[action]}}]}}};
};
test('only full CJ contracts and complete, disjoint SKU lists authorize program exceptions',async()=>{
  const result=await activeTerms(termsClient,tracked,binding,now);
  assert.equal(result.days,7);
  assert.equal(result.variants.find(v=>v.sku===combo.sku).bps,1500);
  assert.equal(result.variants.find(v=>v.sku===shade.sku).bps,1000);
  assert.equal(result.variants.find(v=>v.sku===tracked[0].sku).bps,600);
  for(const change of [
    x=>{x.publisher.contracts.count=0;},
    x=>{x.publisher.contracts.resultList[0].status='EXPIRED';},
    x=>{x.publisher.contracts.resultList[0].programTerms.actionTerms[0].commissions[1].situation={id:'special'};},
  ]) await assert.rejects(activeTerms(async()=>{const x=await termsClient('terms');change(x);return x;},tracked,binding,now));
  await assert.rejects(activeTerms(async(op,id)=>op==='items'?{itemList:{id,items:{records:[{sku:combo.sku}],nextPage:null}}}:termsClient(op),tracked,binding,now));
  await assert.rejects(activeTerms(async(op,id)=>op==='items'?{itemList:{id,items:{records:[],nextPage:'loop'}}}:termsClient(op),tracked,binding,now));
});

function product(t) {
  const link='https://us.switch-bot.com/products/'+t.handle+'?variant='+t.variantId;
  return {link,condition:'NEW',id:'row-'+t.sku,adId:'789',advertiserId:'5661292',title:'SwitchBot '+t.handle,brand:'SwitchBot',isDeleted:false,
    targetCountry:'US',gtin:t.sku,lastUpdated:at(-2),price:{amount:'120',currency:'USD'},availability:'IN_STOCK',
    linkCode:{clickUrl:'https://www.tkqlhce.com/click-222-789?url='+encodeURIComponent(link)+'&cjsku=row-'+t.sku}};
}
const query=rows=>async()=>({shoppingProducts:{resultList:rows,count:rows.length,totalCount:rows.length}});
const feed=rows=>readPrices(query(rows),cj,tracked,now);
test('new official price, out of stock, identity mismatch, stale data, recurring program and no public terms',async()=>{
  const rows=tracked.map(product);
  rows[0].lastUpdated=at(-24);
  rows[1].gtin=rows[0].gtin;
  rows[4].availability='OUT_OF_STOCK';
  const prices=await feed(rows);
  assert.equal(prices.current,tracked.length-1);
  assert.equal(prices.rows.length,tracked.length-2);
  await assert.rejects(feed([rows[0],rows[0]]));
  const terms=await activeTerms(termsClient,tracked,binding,now);
  const span={observedAt:at(0),validUntil:at(24)};
  const data={schema:1,...span,terms,feed:prices,binding,registry:digest(registry),account:{status:'joined',checkedAt:at(0),
    productLinks:{status:'ready',binding,...span,base:'https://www.tkqlhce.com/click-222-15037301-1765904904000'}}};
  const run=(d,t=now)=>projectCJ('',d,{catalogIdentities:{}},config,registry,profiles,t);
  const store=await run(data);
  assert.equal(store.unavailable.length,1);
  assert.equal(store.links.length,tracked.length-1);
  assert.ok(!store.links.some(link=>link.slug===store.unavailable[0].slug));
  assert.ok(store.links.every(link=>!('price' in link)&&!('available' in link)&&!('salePriority' in link)));
  const checkOnly=await run(data,new Date(at(22)));
  assert.ok(checkOnly.links.some(link=>link.slug===combo.handle));
  assert.equal(checkOnly.report.rows.filter(r=>r.salePriority).length,0);
  assert.equal((await run(data,new Date(at(24)))).links.length,0);
  assert.equal((await run({...data,binding:'other'})).links.length,0);
  assert.equal((await run({...data,account:null})).links.length,0);
  assert.equal(store.report.rows.find(r=>r.slug===combo.handle).grossUSD,18);
  assert.equal(store.report.rows.find(r=>r.slug===shade.handle).grossUSD,12);
  assert.ok(store.products.every(p=>p.url.includes('?sid=fh8-')&&p.affiliate));
  assert.doesNotMatch(JSON.stringify(store.products),/baseBps|grossUSD|commissionId|shopperId/);
  assert.equal((await run({...data,binding:'other'})).products.length,0);
  assert.equal((await run(data,new Date(at(22)))).products.length,0);
  assert.equal((await run({...data,terms:null})).report.rows.filter(r=>r.salePriority).length,0);
  assert.equal((await run({...data,account:null})).products.length,0);
});
test('a failed CJ read and an unobserved denominator are not reported as zero revenue',()=>{
  const md=reportText({generatedAt:now,period,catalog:{},estimates:[],history:[]});
  assert.match(md,/100 usuarios medidos · Sin datos/);
  assert.doesNotMatch(md,/US\$ 0,00/);
});

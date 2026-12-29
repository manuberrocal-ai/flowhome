import test from 'node:test';
import assert from 'node:assert/strict';
import {periodFor,groupCJ,googleObservation,amazonObservation,clickRows,googleClicks,combine} from '../scripts/lib/income.mjs';
import {markdown} from '../scripts/commerce-income.mjs';

const now=new Date('2026-12-24T20:00:00Z');
const period=periodFor(now);
const info={from:period.from,through:period.through,checkedAt:now.toISOString(),complete:true};
const product={asin:'B000000000',netUSD:7.2,shipped:3};
const amazon={...info,currency:'USD',tag:'flowhome-20',source:'amazon.products',market:'US',orders:4,shipped:3,
  netUSD:7.2,products:[product],excludesBonus:true,clicks:40,allClicks:42};
const google={...info,source:'ga4.totalUsers',count:125,host:'flowhome.dev',property:'543571866',zone:'America/Argentina/Buenos_Aires'};
const profile={publisherCompanyId:'123',websiteId:'11'};
const tracked=[{handle:'lamp',variantId:1,sku:'sku1'},{handle:'door',variantId:2,sku:'sku2'}];
const record={commissionId:'1',originalActionId:'1',original:true,publisherId:'123',websiteId:'11',actionType:'item_sale',
  advertiserId:'5661292',actionStatus:'locked',pubCommissionAmountUsd:'10.1',shopperId:'fh8-1',aid:'15037301',items:[{sku:'sku2',quantity:1}]};
const adjustment={...record,commissionId:'2',original:false,items:[],pubCommissionAmountUsd:'-2.3'};
const pending={...record,commissionId:'3',originalActionId:'3',actionStatus:'new',pubCommissionAmountUsd:'12'};
const groups=(rows=[record,adjustment,pending])=>groupCJ(rows,profile,tracked);
const base={period,now,asins:new Map([[product.asin,'curtain']]),google,amazon,cj:groups(),clicks:[{slug:'lamp',event:'cj_click',clicks:22}]};
test('US store replacement isolates historic reports and rejects retired or mixed tracking',()=>{
  const cut=new Date('2026-12-29T03:01:00Z');
  const next=periodFor(cut);
  assert.equal(periodFor(new Date('2026-12-29T02:59:59Z')).amazonTag,'flowhome-20');
  assert.equal(next.from,'2026-12-28');
  assert.equal(next.days,1);
  assert.equal(next.amazonTag,'flowhomedev-20');
  const observation={...amazon,checkedAt:cut.toISOString(),tag:next.amazonTag,from:next.from,through:next.through};
  assert.equal(amazonObservation(observation,next,cut).tag,next.amazonTag);
  assert.throws(()=>amazonObservation({...observation,tag:amazon.tag},next,cut));
  assert.throws(()=>amazonObservation({...amazon,tag:next.amazonTag},period,now));
  assert.throws(()=>amazonObservation({...observation,from:period.from},{...next,from:period.from},cut));
  assert.throws(()=>combine({...base,period:{...period,amazonTag:next.amazonTag}}));
});
test('first positive commission is independent of GA and not inferred from clicks, SIDs or adjustments',()=>{
  const read=records=>combine({...base,amazon:null,google:null,cj:groups(records)}).milestone;
  assert.deepEqual(read([record,record,pending]),{cj:'confirmed',amazon:'unknown',cjConfirmed:1,cjWithEntry:1,cjPending:1});
  const offset={...adjustment,pubCommissionAmountUsd:'-10.1'};
  assert.equal(read([record,offset]).cj,'none');
  assert.equal(read([{...adjustment,pubCommissionAmountUsd:'20'}]).cj,'none');
  assert.equal(read([pending]).cj,'pending');
  assert.equal(read([{...record,websiteId:null}]).cj,'unknown');
  const unrelated=read([record,offset,{...pending,shopperId:null,actionStatus:'closed'}]);
  assert.equal(unrelated.cj,'confirmed');
  assert.equal(unrelated.cjWithEntry,0);
  assert.equal(combine(base).milestone.amazon,'confirmed');
  assert.equal(combine({...base,amazon:{...amazon,products:null,shipped:0}}).milestone.amazon,'review');
});
test('complete days from activation then last 28 distinct local dates, never the QA day',()=>{
  assert.equal(periodFor(new Date('2026-12-22T02:59:59Z')).eligible,false);
  assert.equal(periodFor(new Date('2026-12-22T03:00:00Z')).days,1);
  assert.equal(period.through,'2026-12-23');
  assert.equal(period.from,'2026-12-21');
  assert.equal(periodFor(new Date('2027-02-01T12:00:00Z')).days,28);
  const before=periodFor(new Date('2026-12-20T12:00:00Z'));
  assert.equal(combine({...base,period:before,now:new Date('2026-12-20T12:00:00Z'),google:null,amazon:null,cj:null}).per100,null);
});
test('net in USD counts fees once across both networks and uses one GA4 user denominator',()=>{
  const real=combine({...base,amazon:amazonObservation(amazon,period,now),google:googleObservation(google,period,now)});
  assert.equal(real.netUSD,15);
  assert.equal(real.per100,12);
  assert.equal(real.cj.pendingUSD,12);
  assert.equal(real.cj.per100,6.24);
  assert.equal(real.amazon.per100,5.76);
  assert.equal(real.products[0].slug,'curtain');
  assert.equal(real.products[0].priority,'priorizar');
  assert.equal(real.products.find(r=>r.slug==='door').netUSD,7.8);
  assert.equal(real.products.find(r=>r.slug==='lamp').netUSD,null);
  assert.doesNotMatch(JSON.stringify(real),/commissionId|shopperId|originalActionId|sku2/);
  assert.match(markdown(real),/42 clics/);
});
test('mixed SKU, prior-period correction, duplicate and pending corrections do not inflate results',()=>{
  const mixed=groups([{...record,items:[...record.items,{sku:'sku1',quantity:1}]}]);
  assert.equal(mixed.rows[0].slug,null);
  assert.equal(groups([adjustment]).rows[0].netUSD,-2.3);
  assert.equal(groups([adjustment]).rows[0].slug,null);
  assert.equal(groups([record,record,adjustment]).rows[0].netUSD,7.8);
  assert.equal(groups([record,{...adjustment,actionStatus:'extended'}]).rows[0].netUSD,0);
  assert.equal(groups([pending]).rows[0].orders,0);
  assert.equal(groups([{...record,websiteId:'789'}]).rows.length,0);
  assert.equal(combine({...base,cj:groups([{...record,websiteId:null}])}).netUSD,null);
});
test('unavailable is distinct from zero, refunds can exceed commissions, estimates never count as earnings',()=>{
  for(const bad of [{google:null},{google:{...google,count:0}},{amazon:null},{cj:null}])assert.equal(combine({...base,...bad}).per100,null);
  const result=combine({...base,amazon:{...amazon,products:null,netUSD:-9},tests:[{slug:'a',grossUSD:50,salePriority:1,validUntil:'2026-12-23'}]});
  assert.equal(result.trial.length,0);
  assert.equal(result.per100,-0.96);
  assert.equal(combine({...base,amazon:{...amazon,products:[],shipped:0,netUSD:0},cj:groups([])}).per100,0);
});
test('button totals stay separate from product clicks and sales; stale observations fail closed',()=>{
  const positions=[{event:'affiliate_click',position:'product_profile',clicks:7}];
  const report=combine({...base,positions});
  assert.equal(report.per100,12);
  assert.equal(report.products.length,3);
  assert.match(markdown(report),/product_profile · 7 clics/);
  assert.throws(()=>combine({...base,positions:[...positions,...positions]}));
  assert.throws(()=>combine({...base,google:{...google,through:'2026-12-12'}}));
  assert.throws(()=>combine({...base,amazon:{...amazon,checkedAt:'2026-12-21T00:00:00Z'}}));
});
test('other properties, dates, stale, partial, total mismatches and duplicate ASINs rejected',()=>{
  for(const data of [{complete:false},{checkedAt:'2026-12-23'},{checkedAt:'2026-12-25'},{from:'2026-11-22'},{through:'2026-12-25'}]){
    assert.throws(()=>amazonObservation({...amazon,...data},period,now));
    assert.throws(()=>googleObservation({...google,...data},period,now));
  }
  for(const bad of [{netUSD:8},{currency:'EUR'},{tag:'x'},{excludesBonus:false},{products:[product,product],shipped:6,netUSD:14.4}])
    assert.throws(()=>amazonObservation({...amazon,...bad},period,now));
  for(const bad of [{count:-1},{property:'1'},{host:'localhost'},{source:'sessions'}])
    assert.throws(()=>googleObservation({...google,...bad},period,now));
  assert.throws(()=>clickRows([...base.clicks,...base.clicks]));
});
test('GA product clicks require exact property, host and complete unsampled aggregate data',async()=>{
  const env={FLOWHOME_GA4_PROPERTY_ID:'543571866',FLOWHOME_GA4_ACCESS_TOKEN:'local-test-only'};
  const fixture={metadata:{timeZone:google.zone},dimensionHeaders:[{name:'eventName'},{name:'customEvent:product_slug'}],
    metricHeaders:[{name:'eventCount'}],rowCount:1,rows:[{dimensionValues:[{value:'cj_click'},{value:'lamp'}],metricValues:[{value:'22'}]}]};
  const request=f=>async (url,options)=>{
    assert.match(url,/543571866:runReport$/);
    assert.equal(JSON.parse(options.body).dimensionFilter.andGroup.expressions[0].filter.stringFilter.value,'flowhome.dev');
    return {ok:true,json:async()=>f};
  };
  assert.deepEqual(await googleClicks(period,env,request(fixture)),base.clicks);
  for(const bad of [{rowCount:2},{metadata:{...fixture.metadata,subjectToThresholding:true}},{metadata:{...fixture.metadata,samplingMetadatas:[{}]}}])
    await assert.rejects(googleClicks(period,env,request({...fixture,...bad})));
});

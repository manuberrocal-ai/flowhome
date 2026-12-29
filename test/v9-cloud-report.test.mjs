import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runPrivate,cjReader} from '../scripts/cloud/measure.mjs';
import {journey,journeyLines} from '../scripts/lib/ga-journey.mjs';
import {reportingPeriod,measuredWindow} from '../scripts/lib/cj-earnings.mjs';

const env={FLOWHOME_PRIVATE_MEASUREMENT:'true',FLOWHOME_GA4_PROPERTY_ID:'543571866',FLOWHOME_GA4_ACCESS_TOKEN:'google-fixture',
  FLOWHOME_GA4_COVERAGE_FROM:'2026-11-01',CJ_REPORT_TOKEN:'cj-fixture',CJ_COMPANY_ID:'9234',CJ_WEBSITE_ID:'7234',CF_PRIVATE_ACCOUNT:'a'.repeat(32),
  CF_PRIVATE_KV:'b'.repeat(32),CF_PRIVATE_TOKEN:'cf-fixture'};
const now=new Date('2026-12-20T18:00:00Z');
test('activation only counts overlapping complete days in Buenos Aires',()=>{
  const full=reportingPeriod(now);
  for(const day of [undefined,'','2026-12-20','2026-11-31','2026-12-19T10:00:00Z']) assert.equal(measuredWindow(full,day),null);
  assert.equal(measuredWindow(full,'2026-11-22'),full);
  assert.deepEqual(measuredWindow(full,'2026-12-19'),{...full,from:'2026-12-19',since:'2026-12-19T03:00:00Z'});
});
const meta={timeZone:'America/Argentina/Buenos_Aires'};
const response=data=>Response.json({data});
const metric=value=>({value:String(value)});
function ga(body){
  if(body.funnel){
    const names=body.funnel.steps.map(s=>s.filterExpression.funnelEventFilter.eventName);
    assert.equal(body.funnel.isOpenFunnel,false);
    assert.equal(body.dimensionFilter.filter.stringFilter.value,'flowhome.dev');
    return {funnelTable:{dimensionHeaders:[{name:'funnelStepName'}],metricHeaders:[{name:'activeUsers'}],
      rows:names.map((name,i)=>({dimensionValues:[metric((i+1)+'. '+name)],metricValues:[metric(40-i*5)]}))}};
  }
  if(!body.dimensions)return {metadata:meta,rowCount:1,metricHeaders:[{name:'totalUsers'}],rows:[{metricValues:[metric(100)]}]};
  assert.equal(body.dimensionFilter.andGroup.expressions[0].filter.stringFilter.value,'flowhome.dev');
  return {metadata:meta,rowCount:1,dimensionHeaders:[{name:'eventName'}],metricHeaders:[{name:'totalUsers'},{name:'eventCount'}],
    rows:[{dimensionValues:[metric('page_view')],metricValues:[metric(100),metric(350)]}]};
}
function fake(writes){
  return async (url,opts)=>{
    const {hostname}=new URL(url);
    const body=JSON.parse(opts.body);
    assert.equal(opts.redirect,'error');
    if(hostname==='api.cloudflare.com'){
      assert.equal(opts.headers.Authorization,'Bearer cf-fixture');
      assert.equal(opts.method,'PUT');
      assert.match(url,/\/values\/flowhome-private-v1\?expiration_ttl=86400$/);
      writes.push(body);
      return Response.json({success:true});
    }
    if(hostname==='analyticsdata.googleapis.com'){
      assert.equal(opts.headers.Authorization,'Bearer google-fixture');
      assert.deepEqual(body.dateRanges,[{startDate:'2026-11-22',endDate:'2026-12-19'}]);
      return Response.json(ga(body));
    }
    assert.equal(opts.headers.Authorization,'Bearer cj-fixture');
    const q=body.query;
    assert.equal([...q].filter(c=>c==='{').length,[...q].filter(c=>c==='}').length);
    if(hostname==='commissions.api.cj.com'){
      assert.match(q,/sincePostingDate:"2026-11-22T03:00:00Z"/);
      return response({publisherCommissions:{count:1,payloadComplete:true,records:[{publisherId:'9234',advertiserId:'5661292',websiteId:'7234',commissionId:'87654321',postingDate:'2026-12-17T06:15:00Z',
        original:true,originalActionId:'98989',shopperId:'private-sid',actionType:'item_sale',actionStatus:'locked',pubCommissionAmountUsd:'12.37'}]}});
    }
    if(hostname==='programs.api.cj.com'){
      const rate=(id,value)=>({itemList:id?{id}:null,rate:{type:'PERCENT',value,currency:null},situation:null,promotionalProperties:[],isViewThrough:false});
      const action={actionTracker:{type:'item_sale'},referralPeriod:7,performanceIncentives:[],commissions:[rate(null,6),rate('56180',15),rate('60802',10)]};
      return response({publisher:{contracts:{count:1,totalCount:1,resultList:[{status:'ACTIVE',advertiserId:'5661292',startTime:'2026-11-01T00:00:00Z',endTime:null,programTerms:{actionTerms:[action]}}]}}});
    }
    if(hostname==='graph.cj.com'){
      const id=q.includes('56180')?'56180':'60802';
      return response({itemList:{id,items:{nextPage:null,records:[{sku:'fixture-'+id}]}}});
    }
    assert.equal(hostname,'ads.api.cj.com');
    return response({shoppingProducts:{count:1,totalCount:1,resultList:[{advertiserId:'5661292',id:'old',isDeleted:false,lastUpdated:'2022-08-19T12:00:00Z'}]}});
  };
}
test('private scheduled run confines credentials, strips order data and discards the stale offer',async()=>{
  const writes=[];
  await runPrivate(env,now,fake(writes));
  assert.equal(writes.length,1);
  const [s]=writes;
  assert.equal(s.per100,12.37);
  assert.equal(s.journey.sequences.direct.cj_click,35);
  assert.equal(s.journey.sequences.studio.cj_click,25);
  assert.equal(s.catalog.current,0);
  assert.equal(s.catalog.prices.length,0);
  assert.doesNotMatch(JSON.stringify(s),/private-sid|fixture|87654321|98989|commissionId|shopperId|clickUrl|Authorization/);
  assert.match(journeyLines(s.journey).join(' '),/40 → 35 → 30 → 25/);
});
test('no permission, reused namespace, invalid operation, redirects or partial CJ results fail closed',async()=>{
  const writes=[];
  for(const diff of [{CF_PRIVATE_TOKEN:''},{FLOWHOME_PRIVATE_MEASUREMENT:'false'},{PUBLIC_OFFERS_NAMESPACE:env.CF_PRIVATE_KV},{CF_PRIVATE_ACCOUNT:'../'}])
    await assert.rejects(runPrivate({...env,...diff},now,fake(writes)));
  const cj=cjReader({publisherCompanyId:'1',websiteId:'2'},'fixture',async()=>Response.json({data:{},errors:[{message:'partial'}]}));
  for(const args of [['terms'],['items','56180','"'],['catalog','0'],['sales','yesterday','today'],['change']])await assert.rejects(cj(...args));
  assert.equal(writes.length,0);
});
test('failures and partial paths do not invent conversions or replace totals with event sums',async()=>{
  const period=reportingPeriod(now);
  assert.equal(await journey(period,{},fake([])),null);
  for(const mutation of [d=>{d.rowCount=2;},d=>{d.metadata={...meta,subjectToThresholding:true};},d=>{d.rows[0].dimensionValues[0].value='unexpected';}])
    await assert.rejects(journey(period,env,async(url,opts)=>{const data=ga(JSON.parse(opts.body));mutation(data);return Response.json(data);}));
  const result=await journey(period,env,async(url,opts)=>{
    const data=ga(JSON.parse(opts.body));
    if(data.funnelTable)data.funnelTable.rows[1].metricValues[0]=metric(90);
    return Response.json(data);
  });
  assert.equal(result.sequences.studio,null);
  assert.equal(result.byEvent.page_view.events,350);
  const writes=[];
  await assert.rejects(runPrivate(env,now,(url,opts)=>new URL(url).origin==='https://analyticsdata.googleapis.com'?Response.json({}, {status:403}):fake(writes)(url,opts)));
  assert.equal(writes[0].per100,null);
  assert.equal(writes[0].journey,null);
});
test('scheduled workflow confines reports to the protected environment and a read-only analytics scope',async()=>{
  const yaml=await readFile(new URL('../.github/workflows/private-measurement.yml',import.meta.url),'utf8');
  assert.match(yaml,/environment: flowhome-measurement/);
  assert.match(yaml,/refs\/heads\/main/);
  assert.match(yaml,/auth\/analytics\.readonly/);
  assert.doesNotMatch(yaml,/pull_request|upload-artifact|contents: write|credentials_json/);
});

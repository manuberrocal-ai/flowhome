import assert from 'node:assert/strict';
import test from 'node:test';
import {periodFor,property} from '../scripts/lib/income.mjs';
import {sitePaths,googlePages,pageFlow,pageFlowText,validatePages} from '../scripts/lib/page-flow.mjs';
const period=periodFor(new Date('2026-12-29T11:00:00Z'));
const env={FLOWHOME_GA4_PROPERTY_ID:property,FLOWHOME_GA4_ACCESS_TOKEN:'fixture'};
const path='/product/meross-smart-garage-door-opener/';
const paths=sitePaths('<loc>https://flowhome.dev'+path+'</loc><loc>https://example.test/ignored/</loc>');
const rows=[{path,event:'page_view',count:10},{path,event:'affiliate_click',count:3},{path,event:'list_add',count:2},
  {path:'/?test=never-record',event:'page_view',count:1},{path:'/ignored/',event:'page_view',count:1},
  {path:'/quiz/',event:'cj_click',count:2}];
const totals={page_view:12,list_add:2,affiliate_click:3,cj_click:2};
const input={complete:true,totals,rowCount:rows.length,rows};
const response=(fields,values)=>({
  dimensionHeaders:fields.map(name=>({name})),metricHeaders:[{name:'eventCount'}],
  metadata:{timeZone:'America/Buenos_Aires'},rowCount:values.length,rows:values.map(r=>({
    dimensionValues:fields.map(field=>({value:field==='eventName'?r.event:r.path})),metricValues:[{value:String(r.count)}]
  }))
});
const summary=response(['eventName'],Object.entries(totals).map(([event,count])=>({event,count})));
const detail=response(['eventName','pagePath'],rows);
test('page exits are event rates, reconciled independently without leaking arbitrary inbound paths',()=>{
  const safe=validatePages(input,paths);
  assert.deepEqual(validatePages(safe,paths),safe);
  assert.doesNotMatch(JSON.stringify(safe),/never-record|ignored/);
  const clicks=[{event:'affiliate_click',clicks:3},{event:'cj_click',clicks:2}];
  const report=pageFlow(safe,clicks,clicks);
  assert.equal(report.rows.length,3);
  assert.deepEqual(report.rows[0],{path,views:10,saves:2,amazon:3,cj:0,exitsPer100Views:30});
  assert.equal(report.rows.find(r=>r.path==='/quiz/').exitsPer100Views,null);
  assert.equal(report.rows.find(r=>r.path==='(other pages)').views,2);
  assert.equal(pageFlow(safe,clicks,[]),null);
  assert.equal(pageFlow(safe,[],clicks),null);
  assert.match(pageFlowText(report).join(' '),/Sin base/);
  assert.match(pageFlowText(null).join(' '),/Sin desglose/);
});
test('duplicate, partial, empty, malformed or unreconciled evidence never becomes zero traffic',()=>{
  for(const change of [{complete:false},{rowCount:4},{rowCount:0,rows:[]},{totals:{...totals,affiliate_click:2}},
    {rows:[...rows,rows[0]],rowCount:7},{rows:[...rows,{event:'sale',path,count:1}],rowCount:7},
    {rows:[...rows,{event:'cj_click',path,count:-1}],rowCount:7}]){
    assert.throws(()=>validatePages({...input,...change},paths));
  }
});
test('GA4 page reader asks for event totals and then paths with the same exact host, period and metric',async()=>{
  let calls=0;
  const result=await googlePages(period,env,paths,async(url,options)=>{
    calls++;
    assert.equal(url,'https://analyticsdata.googleapis.com/v1beta/properties/'+property+':runReport');
    const body=JSON.parse(options.body);
    assert.deepEqual(body.dateRanges,[{startDate:'2026-12-28',endDate:'2026-12-28'}]);
    assert.equal(options.redirect,'error');
    assert.deepEqual(body.dimensionFilter.andGroup.expressions[0].filter,
      {fieldName:'hostName',stringFilter:{matchType:'EXACT',value:'flowhome.dev',caseSensitive:true}});
    assert.deepEqual(body.dimensionFilter.andGroup.expressions[1].filter.inListFilter.values,Object.keys(totals));
    assert.deepEqual(body.metrics,[{name:'eventCount'}]);
    assert.deepEqual(body.dimensions.map(d=>d.name),calls===1?['eventName']:['eventName','pagePath']);
    return {ok:true,json:async()=>calls===1?summary:detail};
  });
  assert.equal(calls,2);
  assert.deepEqual(result,validatePages(input,paths));
  assert.equal(await googlePages(period,{},paths,()=>assert.fail()),null);
  assert.equal(await googlePages({...period,eligible:false},env,paths,()=>assert.fail()),null);
});
test('the private report omits incomplete or thresholded GA4 page data',async()=>{
  for(const change of [{rowCount:999},{rows:[],rowCount:0},{dimensionHeaders:[]},{metricHeaders:[{name:'totalUsers'}]},
    ...[{subjectToThresholding:true},{timeZone:'UTC'},{dataLossFromOtherRow:true},{samplingMetadatas:[{}]},
      {schemaRestrictionResponse:{activeMetricRestrictions:[{}]}}].map(m=>({metadata:{...detail.metadata,...m}})),
    {rows:detail.rows.map((r,i)=>i?r:{...r,metricValues:[{value:'7'}]})}]){
    let i=0;
    await assert.rejects(googlePages(period,env,paths,async()=>({ok:true,json:async()=>i++?{...detail,...change}:summary})));
  }
});

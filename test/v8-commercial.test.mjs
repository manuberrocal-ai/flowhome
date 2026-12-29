import {test} from 'node:test';
import assert from 'node:assert/strict';
import {diagnoseCJ} from '../scripts/lib/cj-status.mjs';
import {digest} from '../scripts/lib/commerce-cycle-core.mjs';
import {previewMarket} from '../scripts/lib/market-preview.mjs';
import {amazonCuts,salesScore,metrics,commercialBoard} from '../scripts/lib/v8-commercial.mjs';
import {readSetup,planFor,budget} from '../src/lib/setup-plan.ts';

const now=new Date('2026-12-01T11:01:00Z');
const reg={reviewUSCollections:true};
const profile={handle:'room-light',storeId:'wyze',sku:'ABC',variantId:123,variant:'White',tip:'Check size.',category:'smart-lighting'};
const row={...profile,store:'Wyze',name:'Room light',market:'US',currency:'USD',price:29.99,available:true,
  url:'https://www.wyze.com/products/room-light?variant=123',directCheck:true,observedAt:'2026-12-01T11:00:00Z',validUntil:'2026-12-02T11:00:00Z'};
function check(patch={},time=now,profiles=[profile],extra=[],catalogIdentities={}) {
  return previewMarket({market:{checked:true,references:[{...row,...patch},...extra],fingerprint:digest(reg)},catalogIdentities},reg,profiles,time);
}
test('Private preview keeps a unique exact US store variant. No commercial metadata',()=>{
  const [item]=check();
  assert.equal(item.price,29.99);
  for(const field of ['affiliate','featured','clickUrl','commission']) assert.ok(!(field in item));
  assert.equal(check({},now,[profile,profile]).length,0);
  assert.equal(check({},now,[profile],[row]).length,0);
  assert.equal(check({},now,[profile],[],{'study-room-light':true}).length,0);
});
test('Private store reference fails closed on expired, future or inexact observations',()=>{
  assert.deepEqual(check({},new Date(row.validUntil)),[]);
  for(const patch of [{price:0},{price:'29'},{price:Infinity},{currency:'EUR'},{market:'CA'},{directCheck:false},
    {available:1},{url:row.url+'&x=1'},{url:'https://example.org'},{sku:'B'},{variantId:124},{variant:'Black'},
    {observedAt:'2026-12-01T12:00:00Z'},{observedAt:'2026-11-30T11:00:00Z'},{catalogReference:'existing'}])
    assert.deepEqual(check(patch),[]);
});
test('Sold out items retain a label without price or purchase destination',()=>{
  const [item]=check({available:false});
  assert.equal(item.available,false);
  assert.equal(item.price,undefined);
  assert.equal(item.url,undefined);
});
test('Report ratios distinguish zero sales from unknown metrics and exclude refunds once',()=>{
  const r={from:'2026-11-01',through:'2026-11-30',sessions:400,engaged:60,started:50,finished:25,shopVisits:20,clicks:25,orders:3,returns:1,settledUSD:16,costsUSD:4};
  assert.deepEqual(metrics(r,now),{period:r.from+' — '+r.through,sessions:400,interaction:15,completion:50,exit:5,orders:2,conversion:8,net:12,net1000:30});
  for(const patch of [{returns:4},{through:'2026-11-31'},{through:'2026-12-04'},{settledUSD:NaN},{started:24},{costsUSD:null},{sessions:0}])
    assert.equal(metrics({...r,...patch},now),null);
  assert.equal(metrics(null,now),null);
  assert.equal(metrics({...r,orders:0,returns:0,settledUSD:0},now).net1000,-10);
  assert.equal(metrics({...r,sessions:0,started:0,finished:0,engaged:0,shopVisits:0,orders:0,returns:0,clicks:0,settledUSD:0},now).net1000,null);
});
test('Amazon store reports remain separate from sessions and attributed product figures',()=>{
  const item={market:'US',from:'2026-11-01',through:'2026-11-30',clicks:4,orderedItems:0,earningsUSD:0};
  const cuts=amazonCuts([{...item,extra:'private'},{...item,market:'CA'},{...item,through:'2026-12-08'},{...item,clicks:-1}],now);
  assert.deepEqual(cuts,[{from:item.from,through:item.through,clicks:4,orderedItems:0,earningsUSD:0}]);
  assert.equal(metrics(item,now),null);
});
test('Dashboard escapes model text and distinguishes missing periods from zero',()=>{
  const html=commercialBoard({generatedAt:now.toISOString(),market:{rows:[{...row,name:'<img src=x>'}]},summary:{},switchBotCJ:{rows:[]},evaluations:[]});
  assert.ok(html.includes('&lt;img src=x&gt;') && html.includes('Sin datos') && !html.includes('<img src=x>'));
});
test('Ranking needs current observations and cannot exceed 100',()=>{
  const r={kept:30,performance:{clicks:100,days:10},gross:50,demandCurrent:true,demand:{value:20000},ageHours:0,confidence:1,available:true};
  assert.equal(salesScore(r),100);
  assert.ok(salesScore({...r,ageHours:18,kept:1,demandCurrent:false})<salesScore(r));
  for(const patch of [{available:false},{gross:0},{ageHours:24},{kept:101},{performance:{clicks:10}},{performance:null}])
    assert.equal(salesScore({...r,...patch}),null);
});
test('SwitchBot diagnostics require explicit read access and a local credential',async()=>{
  let calls=0;
  const fake=()=>{calls++;};
  for(const env of [{},{FLOWHOME_CJ_SWITCHBOT_READ_APPROVED:'true'},{FLOWHOME_CJ_TOKEN:'fixture'}])
    await diagnoseCJ(config,env,fake);
  await diagnoseCJ({...config,publisherCompanyId:'1&2'},access,fake);
  assert.equal(calls,0);
});
const config={publisherCompanyId:'1234',advertiserId:'5661292'};
const access={FLOWHOME_CJ_SWITCHBOT_READ_APPROVED:'true',FLOWHOME_CJ_TOKEN:'fixture'};
const xml='<cj-api><advertisers records-returned="1"><advertiser><advertiser-id>5661292</advertiser-id><account-status>Active</account-status><relationship-status>joined</relationship-status></advertiser></advertisers></cj-api>';
test('Only an active joined advertiser can trigger a second, read-only feed lookup',async()=>{
  for(const body of [xml.replace('joined','pending'),xml.replace('5661292','345'),xml.replace('Active','Inactive'),xml+xml,'',xml.replace('joined','notjoined')]){
    let calls=0;
    const out=await diagnoseCJ(config,access,async()=>{calls++;return new Response(body);});
    assert.notEqual(out.status,'joined');assert.equal(calls,1);
  }
  for(const count of [0,25,-1,null]){
    const requests=[];
    const result=await diagnoseCJ(config,access,async(url,opts)=>{
      requests.push([url,opts]);
      return new Response(requests.length===1?xml:JSON.stringify({data:{shoppingProducts:{totalCount:count}}}));
    });
    assert.equal(requests.length,2);
    assert.equal(requests[0][1].redirect,'error');
    assert.equal(requests[1][0],'https://ads.api.cj.com/query');
    assert.match(requests[1][1].body,/partnerStatus:JOINED/);
    assert.deepEqual(result,{status:'joined',usdRecords:count===-1?null:count});
  }
});
test('CJ errors never echo secrets or infer an approval',async()=>{
  const result=await diagnoseCJ(config,access,async()=>{throw Error(access.FLOWHOME_CJ_TOKEN);});
  assert.deepEqual(result,{status:'lookup_unavailable'});
});
test('Window type takes precedence over upselling a hub',()=>{
  for(const [control,expected] of [['near',['blinds']],['owned',['blinds']],['mini',['blinds','mini']],['remote',['blinds','hub']]])
    assert.deepEqual(planFor(readSetup({fit:'wand',control})).items,expected);
  for(const fit of ['roller','curtain','other'])
    assert.deepEqual(planFor(readSetup({fit,control:'remote'})).items,fit==='other'?[]:[fit]);
  assert.deepEqual(planFor(readSetup({fit:'other',mode:'movie'})).items,['bulb']);
});
test('Amounts and local options stay bounded. Incomplete baskets never claim a total',()=>{
  assert.equal(readSetup({windows:9,ceiling:10000}).windows,1);
  assert.equal(readSetup({windows:2,ceiling:185}).ceiling,185);
  assert.equal(readSetup({windows:2,ceiling:-1}).ceiling,0);
  assert.equal(readSetup({system:'other'}).system,'any');
  assert.match(budget([69.99,69.99,39]),/^\$178\.98 total/);
  assert.match(budget([69.99,undefined]),/subtotal/);
});

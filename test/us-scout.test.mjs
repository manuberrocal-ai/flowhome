import assert from 'node:assert/strict';
import test from 'node:test';
import {selectUS} from '../scripts/discovery/us-selection.mjs';
import {feeds,parseDevices,researchFeeds} from '../scripts/discovery/us-feeds.mjs';
import {uploadPicks} from '../scripts/cloud/upload-picks.mjs';
import {serve} from '../scripts/cloud/worker.mjs';
import {projectPicks} from '../scripts/cloud/picks.mjs';

const now=new Date('2026-07-04T12:00:00Z'), time=delta=>new Date(+now+delta).toISOString();
const p={name:'Camera',catalogActive:true,slug:'camera',brand:'Example',model:'Cam 100',asin:'B000000001',category:'camera'};
const ref={slug:p.slug,market:'US',store:'Other',price:400,available:true,observedAt:time(-2000),validUntil:time(450000)};
const review={slug:p.slug,asin:p.asin,held:false,ambiguousStore:false,linkValid:true,references:[ref]};
const report={generatedAt:time(-1000),catalogReview:[review]};
const config={minCommissionUSD:1,minObservedClicks:30,minExpectedNetPer100ClicksUSD:1};
const g={country:'USA',type:'web',site:'https://flowhome.dev/',from:'2026-07-02',through:'2026-07-03',
  pages:[{path:'/product/camera/',impressions:10,clicks:1,position:10}]};
const search={current:g}, inputs={now,report,products:[p],config,search};
const evaluation={slug:p.slug,state:'listed',grossCommissionUSD:3,view:{...p,price:110,role:'primary',currency:'USD',observedAt:time(-60),validUntil:time(20000)}};
const select=(extra={})=>selectUS({...inputs,...extra});
const withOffer=(o={},other={})=>select({report:{...report,evaluations:[{...evaluation,...o}]},...other});
const income={asOf:time(-1000),period:{eligible:true,amazonTag:'flowhomedev-20',amazonDayClosed:true,before:time(-55000)},clickDetail:true,
  products:[{slug:p.slug,network:'Amazon',orders:2,clicks:40,netUSD:12}]};
const spike={sourceId:'google-trends-us',market:'US',kind:'search-spike',title:'Example Cam 100',sourceDate:time(-8000),observedAt:time(-500)};
test('editorial trial with visibility and reference is never credited with store revenue or price',()=>{
  const x=select();
  assert.equal(x.picks[0].stage,'explore');assert.equal(x.picks[0].coverage,55);
  assert.equal(x.picks[0].grossUSD,null);
  assert.deepEqual(x.public.items,[{slug:p.slug,expiresAt:ref.validUntil}]);
  assert.equal(select({search:null}).picks.length,0);
});
test('US search is current, unique and comparable. Missing signals receive no bonus',()=>{
  const previous={...g,from:'2026-06-30',through:'2026-07-01',pages:[{...g.pages[0],impressions:3}]};
  assert.equal(select({search:{current:g,previous}}).ranked[0].coverage,75);
  assert.equal(select({search:{current:g,previous:{...previous,through:'2026-06-30'}}}).ranked[0].coverage,55);
  for(const mod of [{country:'ARG'},{pages:[...g.pages,...g.pages]},{from:'2026-06-01',through:'2026-06-05'},{site:'https://other.test/'}])
    assert.equal(select({search:{current:{...g,...mod}}}).picks.length,0);
});
test('a trend needs a matching current brand and model in the US',()=>{
  const pick=mod=>select({search:null,discoveries:[{...spike,...mod}]}).picks.length;
  assert.equal(pick({}),1);
  for(const mod of [{market:'EU'},{title:'Cam 100'},{title:'Example Cam 1000'},{sourceDate:time(-86400000)}])assert.equal(pick(mod),0);
});
test('never reuse expired references, newer stockouts, suspended links, duplicate identity or stale snapshot',()=>{
  for(const mod of [{held:true},{asin:'B000000002'},{linkValid:false},{ambiguousStore:true},
    {references:[ref,{...ref,available:false,observedAt:time(-10)}]},{references:[{...ref,validUntil:time(-1)}]}])
    assert.equal(select({report:{...report,catalogReview:[{...review,...mod}]}}).picks.length,0);
  assert.equal(select({products:[p,p]}).picks.length,0);
  assert.equal(select({report:{...report,generatedAt:time(-86400000)}}).picks.length,0);
});
test('approved trials start before first sale. Low commission, expired offer or mismatched variant cannot fall back',()=>{
  assert.equal(withOffer().picks[0].stage,'trial');
  for(const mod of [{grossCommissionUSD:.20},{grossCommissionUSD:null},{assumptions:['returns']},{view:{...evaluation.view,role:'accessory'}},
    {view:{...evaluation.view,model:'100B'}},{view:{...evaluation.view,validUntil:time(-1)}},{reasons:['insufficient_expected_net']}])
    assert.equal(withOffer(mod).picks.length,0);
});
test('a qualified sale outranks trials only with measured yield, retained orders and no assumed costs',()=>{
  const valid={state:'featured',performance:{clicks:30},observedNetPer100ClicksUSD:10,dailyNetUSD:2,retainedOrdersPerDay:1};
  assert.equal(withOffer(valid).picks[0].stage,'proven');
  for(const mod of [{dailyNetUSD:0},{assumptions:['cpc']},{retainedOrdersPerDay:0},{performance:{clicks:29}}])
    assert.equal(withOffer({...valid,...mod}).picks.length,0);
});
test('matched Amazon outcomes may promote or demote only the corresponding listing, never an unrelated retailer',()=>{
  const m=select({income}).picks[0];assert.equal(m.stage,'measured');assert.equal(m.yieldPer100,30);assert.equal(m.dailyNetUSD,null);
  const poor={...income,products:[{...income.products[0],orders:0,netUSD:0}]};
  assert.equal(select({income:poor}).ranked[0].reasons[0],'weak_return');
  assert.equal(withOffer({}, {income:poor}).picks[0].stage,'trial');
  for(const mod of [{clickDetail:false},{products:[]},{products:[...income.products,...income.products]},
    {period:{...income.period,amazonTag:'another-20'}},{asOf:time(-175000000)}])
    assert.equal(select({income:{...income,...mod}}).picks[0].stage,'explore');
});
test('a new qualified model enters the admissions queue without creating a public URL',()=>{
  const x=withOffer({demand:{metric:'US-search-clicks',periodEnd:time(-5000),value:3}},{products:[]});
  assert.equal(x.admissions[0].slug,p.slug);assert.equal(x.public.items.length,0);
  assert.equal(withOffer({grossCommissionUSD:.25},{products:[],discoveries:[spike]}).admissions.length,0);
});
test('only connected, US, certified devices with exact identities enter research, bad upstreams are isolated',async()=>{
  const item={markets:'United States',connected_capable:'Yes',brand_name:'Example',model_number:'Fan 300',date_certified:'2026-06-04'};
  const rows=[item,...[{markets:'Canada'},{connected_capable:'No'},{model_number:'XX*'},{date_certified:'2028-07-01'}].map(x=>({...item,...x}))];
  assert.equal(parseDevices(feeds[0],JSON.stringify(rows),now).length,1);
  const result=await researchFeeds(now,async url=>new Response(url===feeds[0].url?JSON.stringify(rows):url===feeds[1].url?'[]':'invalid'));
  assert.deepEqual(result.sources.map(s=>s.status),['received','empty','unavailable','unavailable']);
  const x=select({extra:[...result.rows,...result.rows]});assert.equal(x.research.length,1);assert.equal(x.drafts.length,1);
  assert.equal(x.public.items.some(i=>i.slug==='fan-300'),false);
});
import {searchSnapshot} from '../scripts/discovery/us-search.mjs';

test('Search Console reads final US product totals for adjacent 28-day windows and ignores other rows',async()=>{
  const sent=[];
  const send=async(url,options)=>{
    assert.equal(url,'https://www.googleapis.com/webmasters/v3/sites/https%3A%2F%2Fflowhome.dev%2F/searchAnalytics/query');
    assert.equal(options.redirect,'error');
    const request=JSON.parse(options.body);
    sent.push(request);
    if(request.dimensions[0]==='date')return Response.json({rows:[{keys:['2026-07-02']}]});
    const row={keys:['https://flowhome.dev/product/camera/','usa'],clicks:1,position:5,impressions:8};
    return Response.json({rows:[row,{...row,keys:[row.keys[0],'arg']},{...row,keys:[row.keys[0]+'?ref=1','usa']}]});
  };
  const data=await searchSnapshot({now,token:'fixture',send});
  assert.equal(sent.length,3);
  assert.equal(sent[1].dataState,'final');
  assert.equal(sent[1].dimensionFilterGroups[0].filters[0].expression,'USA');
  assert.equal(data.current.through,'2026-07-02');assert.equal(data.current.from,'2026-06-05');
  assert.equal(data.previous.through,'2026-06-04');assert.equal(data.previous.from,'2026-05-08');
  assert.deepEqual(data.current.pages,[{path:'/product/camera/',impressions:8,clicks:1,position:5}]);
  assert.equal(select({search:data}).ranked[0].coverage,75);
});
test('Search Console errors and empty date reports cannot refresh the search evidence',async()=>{
  for(const send of [async()=>Response.json({rows:[]}),async()=>new Response(null,{status:403})])
    await assert.rejects(searchSnapshot({now,token:'fixture',send}));
  await assert.rejects(searchSnapshot({now,token:null}));
});
const raw={version:1,asOf:time(-10),items:[{slug:'camera',expiresAt:time(4000),cost:34,url:'https://invalid.test/'}],private:true};
test('only short lived internal identifiers survive the cloud boundary',async()=>{
  const pub=projectPicks(raw,now);
  assert.deepEqual(pub.items,[{slug:'camera',expiresAt:time(4000)}]);assert.equal(pub.private,undefined);
  assert.equal(projectPicks(raw,new Date(time(4000))).items.length,0);
  for(const mod of [{asOf:time(1)},{items:[{...raw.items[0],slug:'../camera'}]},{items:[{...raw.items[0],expiresAt:time(86400000)}]},{items:[...raw.items,...raw.items]}])
    assert.throws(()=>projectPicks({...raw,...mod},now));
  const request=method=>new Request('https://flowhome.dev/api/catalog/picks',{method});
  const env={US_PICKS_ENABLED:'true',US_PICKS:{get:async()=>raw}};
  assert.equal((await serve(request('POST'),env,undefined,()=>now)).status,405);
  assert.equal((await serve(request('GET'),{},undefined,()=>now)).status,503);
  const response=await serve(request('GET'),env,undefined,()=>now);
  assert.deepEqual(await response.json(),pub);assert.match(response.headers.get('Cache-Control'),/no-store/);
});
test('no write without explicit settings and a matching public catalog slug',async()=>{
  const env={CF_ACCOUNT_ID:'0'.repeat(32),CF_NAMESPACE_ID:'1'.repeat(32),CF_KV_TOKEN:'fixture',US_PICKS_UPLOAD:'true'};
  let n=0;
  const send=async(url,options)=>{n++;assert.match(url,/catalog-picks-us-v1/);assert.equal(options.redirect,'error');
    assert.deepEqual(JSON.parse(options.body),projectPicks(raw,now));return Response.json({success:true});};
  await assert.rejects(uploadPicks(raw,new Set(),env,now,send));
  await assert.rejects(uploadPicks(raw,new Set(['camera']),{},now,send));
  await uploadPicks(raw,new Set(['camera']),env,now,send);assert.equal(n,1);
});

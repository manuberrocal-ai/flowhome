import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildAffiliateUrl} from '../src/lib/amazon.ts';
import {eligibleTrials,extendPicks} from '../scripts/cloud/amazon-picks.mjs';
import {selectUS} from '../scripts/discovery/us-selection.mjs';
import {googleDecisions,property} from '../scripts/lib/income.mjs';
import {decisionPath} from '../src/lib/catalog-feedback.js';

const now=new Date('2027-01-04T18:00:00Z'),asOf=now.toISOString();
const base={version:1,asOf,items:[]},expiresAt='2027-01-04T22:00:00.000Z';
const products=['B00TEST123','B00TEST234','B00TEST345','B00TEST456'].map((asin,i)=>({
  slug:'test-'+i,asin,affiliateUrl:buildAffiliateUrl(asin),brand:'Fixture',model:'Kit '+i,catalogActive:true
}));
const report={generatedAt:asOf,evaluations:[],catalogReview:products.map(({slug,asin})=>
  ({slug,asin,held:false,linkValid:true,ambiguousStore:false,references:[]}))};
const terms=products.map(({slug,asin},i)=>({asin,slug,market:'US',tag:'flowhomedev-20',evidence:'fixture',
  source:'verified-asins',allowCatalogSelection:true,from:'2027-01-01T00:00:00Z',until:expiresAt,bps:200+i*100}));
function candidates(clicks=3,scope='USA',update={}){
  const search={current:{country:scope,site:'https://flowhome.dev/',type:'web',from:'2026-12-26',through:'2027-01-02',
    pages:products.map(({slug})=>({path:'/product/'+slug+'/',clicks,impressions:50,position:4}))}};
  const source={...report,...update};
  const scout=selectUS({products,now,report:source,search,config:{minCommissionUSD:1,minObservedClicks:30}});
  return eligibleTrials({scout:{...scout,from:asOf},products,report:source,now});
}
function client(change={}){
  return {getItems:async ids=>({partialErrors:0,items:ids.map(asin=>({asin,offersV2:{listings:[
    {isBuyBoxWinner:true,condition:{value:'New'},availability:{type:'IN_STOCK'},price:{money:{amount:100,currency:'USD'}},...change}
  ]}}))})};
}
const select=(options={})=>extendPicks({now,products,terms,candidates:candidates(),base,client:client(),...options});
test('US demand and a current, explicitly licensed Amazon quote can add up to three existing models',async()=>{
  assert.equal(candidates().items.length,4);
  assert.deepEqual(await select(),{...base,items:['test-3','test-2','test-1'].map(slug=>({slug,expiresAt}))});
  assert.equal(base.items.length,0);
  const replacement={slug:'original',expiresAt};
  assert.deepEqual((await select({base:{...base,items:[replacement]}})).items.map(x=>x.slug),['original','test-3','test-2']);
});
test('no paused, underpowered, wrong-market, stale, out-of-stock, ambiguous or low-margin trials',async()=>{
  for(const c of [candidates(2),candidates(3,'CAN'),candidates(3,'USA',{catalogReview:report.catalogReview.map(x=>({...x,held:true}))})])
    assert.equal(c.items.length,0);
  for(const changes of [{allowCatalogSelection:false},{until:asOf},{bps:50},{tag:'wrong-20'},{slug:'x'},{evidence:''}])
    assert.deepEqual(await select({terms:terms.map(t=>({...t,...changes}))}),base);
  assert.deepEqual(await select({terms:terms.concat(terms)}),base);
  for(const item of [{availability:{type:'OUT_OF_STOCK'}},{isBuyBoxWinner:false},{price:{money:{amount:200,currency:'EUR'}}}])
    assert.deepEqual(await select({client:client(item)}),base);
  await assert.rejects(select({client:{getItems:async()=>({partialErrors:1,items:[]})}}));
  await assert.rejects(select({candidates:{...candidates(),asOf:expiresAt}}));
});
test('the optional offer job has no write permission, and the publisher has no merchant access',()=>{
  const y=readFileSync('.github/workflows/trends-monitor.yml','utf8');
  const [first,publisher]=y.split('  publish:\n');
  const offer=first.split('  offers:\n')[1];
  assert.match(offer,/environment: flowhome-commercial/);
  assert.match(offer,/contents: read/);
  assert.doesNotMatch(offer,/write|upload-artifact|GITHUB_TOKEN/);
  assert.match(publisher,/needs.offers.result == 'success'/);
  assert.doesNotMatch(publisher,/secrets\.|CLIENT_SECRET|CANDIDATES/);
});
test('separate decision counts cannot become clicks, prices or arbitrary free text',async()=>{
  const env={FLOWHOME_GA4_PROPERTY_ID:property,FLOWHOME_GA4_ACCESS_TOKEN:'fixture'};
  const read=(value,extra={})=>googleDecisions({from:'2027-01-01',through:'2027-01-02'},env,async(_,opts)=>{
    assert.deepEqual(JSON.parse(opts.body).dimensionFilter.andGroup.expressions[1].filter.inListFilter.values,['fit_decision']);
    return {ok:true,json:async()=>({metadata:{timeZone:'America/Argentina/Buenos_Aires',...extra},
      dimensionHeaders:[{name:'eventName'},{name:'customEvent:cta_position'}],metricHeaders:[{name:'eventCount'}],rowCount:1,
      rows:[{dimensionValues:[{value:'fit_decision'},{value}],metricValues:[{value:'3'}]}]})};
  });
  assert.deepEqual(await read('floor_mop'),[{decision:'floor_mop',count:3}]);
  await assert.rejects(read('unknown_text'));
  await assert.rejects(read('blind_owned',{subjectToThresholding:true}));
  assert.equal(await googleDecisions({},{}),null);
});
test('both catalog surfaces can return the task instead of guesses based on one word',()=>{
  assert.match(decisionPath('smart home starter kit')[2],/starter-kit/);
  assert.match(decisionPath('smart lock without changing deadbolt')[2],/august-wifi/);
  assert.match(decisionPath('robot vacuum and mop')[2],/floor=mop/);
  assert.equal(decisionPath('robot vacuum without mop'),undefined);
  assert.equal(decisionPath('Hue starter kit'),undefined);
});

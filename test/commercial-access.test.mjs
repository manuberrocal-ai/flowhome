import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {checkAmazon,checkCJ,reviewAccess,shortlist} from '../scripts/cloud/commercial-access.mjs';
import {impactCatalog} from '../scripts/cloud/impact-catalog.mjs';
import {readProducts} from '../scripts/lib/content-utils.mjs';
import {buildAffiliateUrl} from '../src/lib/amazon.ts';

const now=new Date('2027-01-02T12:00:00Z'),at=h=>new Date(+now+h*3600000).toISOString();
const a={source:'cj',product:'one',account:'merchant',market:'US',currency:'USD',price:'149.99',stock:'IN_STOCK',bps:600,observedAt:at(-1),expires:at(22)};
test('estimates are gross per unit, and do not get a net value without reconciled performance',()=>{
  const b={...a,product:'other',price:120,bps:1500};
  assert.deepEqual(shortlist([a,b],now).map(x=>[x.estimatedUSD,x.netPer100]),[[18,null],[8.99,null]]);
  const report={...a,reconciled:true,clicks:50,orders:2,netCents:432,through:at(-6)};
  assert.equal(shortlist([a,b],now,[report])[0].netPer100,8.64);
  for(const change of [{account:'another'},{product:'else'},{source:'impact'}]){
    assert.equal(shortlist([a],now,[{...report,...change}])[0].netPer100,null);
  }
  for(const change of [{market:'DE'},{reconciled:false},{through:at(-400)},{orders:0},{netCents:-100}]){
    assert.equal(shortlist([a],now,[{...report,...change}]).length,0);
  }
});
test('hold expired, non-US, zero-value, unavailable, duplicate and sub-dollar offers',()=>{
  for(const bad of [{market:'GB'},{currency:'CAD'},{price:0.50},{stock:'BACKORDER'},{stock:'OUT_OF_STOCK'},
    {bps:null},{bps:10001},{expires:at(0)},{observedAt:at(-24)},{observedAt:at(1)},{expires:at(24)},{price:Infinity}]){
    assert.deepEqual(shortlist([{...a,...bad}],now),[]);
  }
  assert.deepEqual(shortlist([a,a],now),[]);
});
test('reading is opt-in and errors cannot echo the authorization header',async()=>{
  let calls=0;
  const fetcher=async(url,opts)=>{calls++;assert.equal(opts.redirect,'error');throw Error('private-provider-value');};
  const off=await reviewAccess({},now,fetcher);
  assert.equal(calls,0);assert.equal(off.cj.status,'off');
  assert.equal((await reviewAccess({FLOWHOME_READ_CJ:'true'},now,fetcher)).cj.status,'awaiting_access');
  assert.equal(calls,0);
  const result=await reviewAccess({FLOWHOME_READ_CJ:'true',CJ_COMPANY_ID:'1',CJ_WEBSITE_ID:'2',CJ_REPORT_TOKEN:'test',
    FLOWHOME_READ_IMPACT:'true',FLOWHOME_READ_AMAZON:'true'},now,fetcher);
  assert.equal(calls,1);assert.deepEqual(Object.values(result),Array(3).fill({status:'incomplete'}));
});
const amazonItem=asin=>({asin,offersV2:{listings:[{isBuyBoxWinner:true,condition:{value:'New'},
  availability:{type:'IN_STOCK'},price:{money:{currency:'USD',amount:100}}}]}});
test('Amazon batches only tagged direct ASINs, never inherits a rate from the retail category',async()=>{
  const ids=[],products=readProducts();
  const api={getItems:async batch=>{assert.ok(batch.length<=10);ids.push(...batch);return {partialErrors:0,items:batch.map(amazonItem)};}};
  const offer=await checkAmazon(api,products,now);
  assert.ok(ids.length>10);
  assert.ok(ids.every(id=>buildAffiliateUrl(id)&&id!=='B08R8N3Q7C'));
  assert.equal(shortlist(offer.rows,now).length,0);
  const rule={asin:ids[0],market:'US',tag:'flowhomedev-20',source:'verified-asins',evidence:'fixture',bps:300,from:at(-1),until:at(1)};
  const good=await checkAmazon(api,products,now,[rule]);
  assert.equal(shortlist(good.rows,now)[0].estimatedUSD,3);
  assert.equal(shortlist(good.rows,new Date(at(2))).length,0);
  await assert.rejects(checkAmazon({getItems:async()=>({partialErrors:1,items:[]})},products,now));
});
test('Amazon excludes member deals, unavailable offers, mismatched identifiers and sellers',async()=>{
  const p=readProducts().find(p=>p.affiliateUrl&&buildAffiliateUrl(p.asin)===p.affiliateUrl);
  for(const patch of [{dealDetails:{accessType:'PRIME_EXCLUSIVE'}},{condition:{value:'Used'}},{isBuyBoxWinner:false},
    {availability:{type:'OUT_OF_STOCK'}},{price:{money:{currency:'CAD',amount:12}}}]){
    const item=amazonItem(p.asin);Object.assign(item.offersV2.listings[0],patch);
    assert.equal((await checkAmazon({getItems:async()=>({items:[item],partialErrors:0})},[p],now)).rows.length,0);
  }
  await assert.rejects(checkAmazon({getItems:async()=>({items:[amazonItem('B000000000')],partialErrors:0})},[p],now));
});
const catalog={Id:'11',CampaignId:'22',CampaignName:'Roborock US',Currency:'USD',ServiceAreas:'US',DateLastUpdated:at(-1),NumberOfItems:'1'};
const payout={EventTypeId:'44',EventCategory:'SALE',PayoutLevel:'ITEM',DefaultPayoutRate:'4.00%',PayoutGroups:[],PayoutRestrictions:[]};
const contract={Id:'33',CampaignId:'22',StartDate:at(-7),Status:'ACTIVE',HasCampaignTerms:false,
  Terms:{TemplateId:'abc',VersionId:'v1',Currency:'USD',EventPayouts:[payout]}};
const item={Id:'11-99',CatalogId:'11',CampaignId:'22',CatalogItemId:'99',StockAvailability:'InStock',IsParent:false,
  Currency:'USD',Condition:'New',CurrentPrice:'249.00',Url:'https://example.org/item'};
const rule={contract:'33',campaign:'22',catalog:'11',version:'v1',template:'abc',item:'99',event:'44',rate:'4.00%',bps:400,evidence:'fixture',from:at(-1),until:at(2)};
const impactEnv={IMPACT_ACCOUNT_SID:'offline-test',IMPACT_AUTH_TOKEN:'test-only',FLOWHOME_READ_IMPACT:'true'};
function fakeImpact({c=catalog,t=contract,i=item}={}){
  return async (url,opt)=>{
    assert.equal(new URL(url).origin,'https://api.impact.com');assert.equal(opt.redirect,'error');
    assert.equal(opt.method,'GET');
    return Response.json(url.includes('/Contracts?')?{Contracts:[t]}:url.includes('/Items?')?{Items:[i]}:{Catalogs:[c]});
  };
}
test('Impact counts only exact catalog, US and active campaign matches, and no payout without a versioned rule',async()=>{
  const run=async (changes,terms=[rule])=>shortlist((await impactCatalog(impactEnv,now,fakeImpact(changes),terms)).rows,now);
  assert.equal((await run())[0].estimatedUSD,9.96);
  assert.deepEqual(await run({},[]),[]);
  for(const changes of [{t:{...contract,Status:'PENDING'}},{c:{...catalog,DateLastUpdated:at(-24)}},{c:{...catalog,ServiceAreas:'AU'}},
    {t:{...contract,HasCampaignTerms:true}},{i:{...item,IsParent:true}},{i:{...item,StockAvailability:'PreOrder'}},
    {t:{...contract,Terms:{...contract.Terms,EventPayouts:[{...payout,PayoutGroups:[{}]}]}}}]){
    assert.deepEqual(await run(changes),[]);
  }
  await assert.rejects(run({i:{...item,CatalogId:'44'}}));
  await assert.rejects(run({c:{...catalog,NumberOfItems:'2'}}));
  const counts=await reviewAccess({...impactEnv,IMPACT_US_VERIFIED_RULES:JSON.stringify([rule])},now,fakeImpact());
  assert.deepEqual(counts.impact,{status:'priced_trials',checked:1,fresh:1,matched:1,trials:1});
});
test('CJ joins the SKU rate to the exact variant and never treats a failed settlement as zero',async()=>{
  const tracked=JSON.parse(readFileSync('data/commerce-market.json')).stores.find(s=>s.id==='switchbot').tracked;
  const [t,t2]=tracked,link='https://us.switch-bot.com/products/'+t.handle+'?variant='+t.variantId;
  const row={link,condition:'NEW',id:'first',adId:'789',advertiserId:'5661292',title:'SwitchBot '+t.handle,brand:'SwitchBot',
    isDeleted:false,targetCountry:'US',gtin:t.sku,lastUpdated:at(-2),price:{amount:'120',currency:'USD'},availability:'IN_STOCK',
    linkCode:{clickUrl:'https://www.tkqlhce.com/click-222-789?url='+encodeURIComponent(link)+'&cjsku=first'}};
  const fee=(id,value)=>({situation:null,itemList:id?{id}:null,promotionalProperties:[],isViewThrough:false,rate:{type:'PERCENT',value,currency:null}});
  const action={actionTracker:{type:'item_sale'},referralPeriod:7,performanceIncentives:[],commissions:[fee(null,3),fee('56180',8),fee('60802',5)]};
  const client=async(op,id)=>{
    if(op==='items')return {itemList:{id,items:{nextPage:null,records:[{sku:id==='56180'?t.sku:t2.sku}]}}};
    if(op==='sales')throw Error('private');
    if(op==='catalog')return {shoppingProducts:{resultList:[row],totalCount:1,count:1}};
    return {publisher:{contracts:{totalCount:1,count:1,resultList:[{status:'ACTIVE',advertiserId:'5661292',startTime:at(-72),endTime:null,programTerms:{actionTerms:[action]}}]}}};
  };
  const run=()=>checkCJ(client,{websiteId:'222',publisherCompanyId:'111'},tracked,now);
  const data=await run();assert.equal(data.settlement,null);assert.equal(shortlist(data.rows,now)[0].estimatedUSD,9.6);
  const env={FLOWHOME_READ_CJ:'true',CJ_COMPANY_ID:'111',CJ_WEBSITE_ID:'222',CJ_REPORT_TOKEN:'fixture'};
  const query=async(_url,opts)=>{
    const q=JSON.parse(opts.body).query;
    const data=q.includes('limit:1,offset:0')?{shoppingProducts:{count:1,totalCount:4}}:
      q.includes('publisherCommissions')?{publisherCommissions:{count:0,records:[],payloadComplete:true}}:
      q.includes('shoppingProducts')?await client('catalog'):q.includes('itemListId')?await client('items',q.includes('56180')?'56180':'60802'):await client('terms');
    return Response.json({data});
  };
  const stats=await reviewAccess(env,now,query);
  assert.deepEqual(stats.cj,{status:'priced_trials',checked:1,fresh:1,matched:1,trials:1,reconciled:true,additionalUsdRows:3});
  row.gtin=t2.sku;assert.equal((await run()).rows.length,0);
  row.gtin=t.sku;row.lastUpdated=at(-25);assert.equal((await run()).rows.length,0);
});
test('read-only workflow runs only on protected main with explicit enablement and no storage',()=>{
  const y=readFileSync('.github/workflows/commercial-access.yml','utf8');
  for(const fragment of ['refs/heads/main','contents: read','flowhome-commercial','FLOWHOME_COMMERCE_CHECKS','FLOWHOME_DAILY_KILL_SWITCH','persist-credentials: false'])assert.ok(y.includes(fragment));
  assert.doesNotMatch(y,/pull_request|write|upload-artifact|npm ci|GITHUB_OUTPUT|GITHUB_ENV/);
});

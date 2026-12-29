import test from 'node:test';
import assert from 'node:assert/strict';
import {collectBatch,putKV,readFeed} from '../scripts/cloud/sync.mjs';
import {fetchSource} from '../scripts/commerce-cycle.mjs';
import {collectMarket} from '../scripts/lib/commerce-market.mjs';
import registry from '../data/commerce-market.json' with {type:'json'};
import {serve} from '../scripts/cloud/worker.mjs';
import {store,permitted,policy,publicOffers} from '../scripts/cloud/public-offers.mjs';
import {neutralOfferPage} from '../src/lib/cj-switchbot-link.ts';
import {channelOffer,channelLinks} from '../src/lib/switchbot-channel.ts';

const now=new Date('2026-12-20T03:00:00.000Z'), clock=()=>now, pid='123456';
const at=h=>new Date(+now+h*3600000);
const grant={enabled:true,source:'store',storeTermsException:true,evidenceRef:'fixture-only',expiresAt:at(36).toISOString(),allowDailyStoreRead:true,
  allowPriceAndStock:true,urlRulesReviewed:true,confirmedCreative:'15037301',websiteId:pid,
  approvedVariants:store.tracked.map(t=>t.variantId)};
const host='www.tkqlhce.com';
const creative={adId:'15037301',advertiser:'5661292',relationship:'joined',deep:'true',linkType:'Text Link',
  name:'SwitchBot Homepage',destination:'https://switchbot.vip/3hCWwVY',click:'https://'+host+'/click-'+pid+'-15037301-1765904904000',
  promotion:'N/A',coupon:'',start:'',end:'',countries:'null'};
const cj={status:'joined',pid,checkedAt:now.toISOString(),links:{status:'links',rows:[creative],total:1,returned:1}};
const request=new Request('https://flowhome.dev/api/catalog/offers');
const env={US_OFFERS_ENABLED:'true',WEBSITE_ID:pid};
function fixture({out,conflict,requests=[]}={}) {
  return async ({url})=>{
    requests.push(url);
    if(url==='https://us.switch-bot.com/robots.txt')return 'User-agent: *\nAllow: /';
    const path=url.replace(/\.js$/,'');
    const handle=path.split('/').at(-1);
    const variants=store.tracked.filter(t=>t.handle===handle).map(t=>({
      title:t.variant,id:t.variantId,sku:t.sku,price:4212,available:out!==t.variantId}));
    if(url!==path) return JSON.stringify({handle,title:'Sample '+handle,variants});
    const offers=variants.map(v=>({'@type':'Offer',url:path+'?variant='+v.id,sku:v.sku,name:v.title,
      priceCurrency:'USD',price:conflict===v.id?'1.99':'42.12',itemCondition:'https://schema.org/NewCondition',
      seller:{name:'SwitchBot US'},availability:'https://schema.org/'+(v.available?'InStock':'OutOfStock')}));
    return '<link rel="canonical" href="'+path+'">Shopify.country="US";Shopify.currency={"active":"USD"}'+
      '<script type="application/ld+json">'+JSON.stringify({'@type':'Product',offers})+'</script>';
  };
}
const mock=opts=>collectBatch(cj,grant,pid,clock,fixture(opts));
test('separate rights for links only require the exact creative and never fetch store or feed',async()=>{
  const links={...grant,source:'links',storeTermsException:false,allowDailyStoreRead:false,
    allowCJFeed:false,allowPriceAndStock:false,allowAffiliateLinks:true};
  const never=()=>assert.fail('unexpected store read');
  for(const patch of [{allowPriceAndStock:true},{allowCJFeed:true},{allowDailyStoreRead:true},{enabled:false},
    {allowAffiliateLinks:false},{storeTermsException:true},{urlRulesReviewed:false},{evidenceRef:null},
    {approvedVariants:[]},{approvedVariants:[5]},{confirmedCreative:'1'}])
    await assert.rejects(collectBatch(cj,{...links,...patch},pid,clock,never));
  await assert.rejects(collectBatch({...cj,status:'inactive'},links,pid,clock,never));
  await assert.rejects(collectBatch(cj,links,pid,clock,never,{rows:[]}));
  const batch=await collectBatch(cj,links,pid,clock,never);
  const reply=await serve(request,{...env,US_OFFERS:{get:async()=>batch}},links,clock);
  assert.equal(reply.status,200);
  const view=await reply.json();
  assert.deepEqual(view.products,[]);
  assert.deepEqual(view.unavailable,[]);
  const rows=channelLinks(view.storeLinks,[host],pid,+now);
  assert.equal(rows.length,21);
  assert.equal(new Set(rows.map(r=>r.url)).size,21);
  assert.doesNotMatch(JSON.stringify(rows),/"(?:price|stock|available|salePriority|sku|approval|cents|publisherId)"/);
  assert.deepEqual(channelLinks(rows,[host],'777',+now),[]);
  assert.deepEqual(channelLinks(rows,['www.example.com'],pid,+now),[]);
  assert.deepEqual(channelLinks(rows,[host],pid,+at(24)),[]);
  assert.deepEqual(channelLinks([rows[0],rows[0]],[host],pid,+now),[]);
  for(const change of [{price:10},{url:rows[1].url},{sourceUrl:rows[1].sourceUrl},{card:{...rows[0].card,price:1}}])
    assert.deepEqual(channelLinks([{...rows[0],...change}],[host],pid,+now),[]);
  assert.throws(()=>publicOffers(batch,links,pid,at(24)));
  assert.throws(()=>publicOffers({...batch,rows:[{...batch.rows[0],available:true}]},links,pid,now));
  const single={...links,expiresAt:at(1).toISOString(),approvedVariants:[links.approvedVariants[0]]};
  const narrow=await collectBatch(cj,single,pid,clock,never);
  assert.equal(narrow.rows.length,1);
  assert.equal(narrow.validUntil,single.expiresAt);
  assert.throws(()=>publicOffers(batch,single,pid,now));
});
test('No authorization, no matching creative or no membership: no store or KV reads',async()=>{
  let reads=0;
  const never=()=>{reads++;throw Error();};
  assert.equal(permitted(policy,pid,now),false);
  for(const change of [{enabled:false},{allowPriceAndStock:false},{allowDailyStoreRead:false},{evidenceRef:null},
    {storeTermsException:false},{urlRulesReviewed:false},{approvedVariants:[7]},{confirmedCreative:'15735830'},{expiresAt:now.toISOString()}]){
    const p={...grant,...change};
    await assert.rejects(collectBatch(cj,p,pid,clock,never));
    assert.equal((await serve(request,{...env,US_OFFERS:{get:never}},p,clock)).status,503);
  }
  for(const patch of [{status:'inactive'},{pid:'123'},{checkedAt:at(-1).toISOString()},
    {links:{...cj.links,rows:[{...creative,deep:'false'}]}}])
    await assert.rejects(collectBatch({...cj,...patch},grant,pid,clock,never));
  assert.equal(reads,0);
});

test('US only. 21 variants on 20 pages, 21 distinct SIDs, one KV object, no secret in response',async()=>{
  const requests=[];
  const batch=await mock({requests});
  assert.equal(requests.length,41);
  assert.equal(new Set(requests).size,41);
  assert.ok(requests.every(u=>u.startsWith('https://us.switch-bot.com/')));
  assert.equal(batch.rows.length,21);
  const cf={...env,CF_ACCOUNT_ID:'a'.repeat(32),CF_NAMESPACE_ID:'b'.repeat(32),CF_KV_TOKEN:'fixture'};
  let saved;
  await putKV(batch,grant,cf,now,async(url,opts)=>{
    assert.equal(opts.method,'PUT');assert.equal(opts.redirect,'error');
    assert.equal(url,'https://api.cloudflare.com/client/v4/accounts/'+cf.CF_ACCOUNT_ID+'/storage/kv/namespaces/'+cf.CF_NAMESPACE_ID+'/values/us-offers-v1?expiration='+(+at(24)/1000));
    saved=JSON.parse(opts.body);
    return Response.json({success:true});
  });
  saved.rows[0].privateField='never-return';
  const response=await serve(request,{...env,US_OFFERS:{get:async()=>saved}},grant,clock);
  assert.equal(response.status,200);
  assert.match(response.headers.get('cache-control'),/no-store/);
  const data=await response.json();
  assert.doesNotMatch(JSON.stringify(data),/never-return|fixture|sku|evidenceRef/);
  assert.equal(data.products.length,21);
  const sids=new Set();
  for(const item of data.products) {
    const url=new URL(item.url);
    const sid=url.searchParams.get('sid');
    assert.equal(sid,'fh8-'+new URL(item.sourceUrl).searchParams.get('variant'));
    sids.add(sid);
    assert.ok(channelOffer(item,[host],pid));
    assert.equal(channelOffer(item,[host]),false);
    assert.equal(channelOffer(item,[host],'555'),false);
    assert.equal(channelOffer({...item,url:item.url.replace(sid,'wrong')},[host],pid),false);
    assert.equal(channelOffer({...item,url:item.url.replace('sid='+sid+'&','')},[host],pid),false);
  }
  assert.equal(sids.size,21);
});

test('Sold out removes price and CTA. A conflicting price removes only the affected variant',async()=>{
  const [a,b]=grant.approvedVariants;
  const data=publicOffers(await mock({out:a,conflict:b}),grant,pid,now);
  assert.equal(data.products.length,19);
  assert.equal(data.unavailable.length,1);
  assert.equal('price' in data.unavailable[0] || 'url' in data.unavailable[0],false);
  const requests=[];
  const limited={...grant,approvedVariants:[a],expiresAt:at(2).toISOString()};
  const one=await collectBatch(cj,limited,pid,clock,fixture({requests}));
  assert.equal(requests.length,3);
  assert.equal(one.validUntil,limited.expiresAt);
  assert.equal(one.rows.length,1);
  await assert.rejects(collectBatch(cj,limited,pid,clock,fixture({conflict:a})));
  await assert.rejects(collectBatch(cj,limited,pid,clock,async()=>'User-agent: *\nDisallow: /products'));
});

test('Worker rejects tampering, stale batches, revocation, KV outage, alternate URLs and writes',async()=>{
  const batch=await mock();
  const reply=(value,time=now,req=request,patch={})=>serve(req,{...env,US_OFFERS:{get:()=>value},...patch},grant,()=>time);
  for (const patch of [{base:batch.base.replace(pid,'123')},{observedAt:at(1).toISOString()},
    {validUntil:at(25).toISOString()},{approval:'old'},{rows:[batch.rows[0],batch.rows[0]]},
    ...[{sku:'x'},{handle:'x'},{variant:'other'},{cents:0},{name:'<img>'}].map(c=>({rows:[{...batch.rows[0],...c}]}))]){
    assert.equal((await reply({...batch,...patch})).status,503);
  }
  assert.equal((await reply(batch,at(24))).status,503);
  assert.equal((await reply(batch,now,request,{US_OFFERS_ENABLED:'false'})).status,503);
  assert.equal((await reply(batch,now,request,{US_OFFERS:null})).status,503);
  assert.equal((await reply(batch,now,new Request(request.url+'?x=1'))).status,404);
  assert.equal((await reply(batch,now,new Request(request.url,{method:'POST'}))).status,405);
  const cfg={...env,CF_ACCOUNT_ID:'1'.repeat(32),CF_NAMESPACE_ID:'2'.repeat(32),CF_KV_TOKEN:'test'};
  await putKV(null,grant,cfg,now,async(_,opts)=>{
    assert.equal((await reply(JSON.parse(opts.body))).status,503);
    return Response.json({success:true});
  });
  await assert.rejects(putKV(batch,grant,cfg,now,async()=>Response.json({success:false})));
  await assert.rejects(putKV(batch,grant,cfg,at(24),()=>assert.fail('expired write')));
});
test('URL restrictions include queries, hashes and encoded names',()=>{
  for(const path of ['/product/switchbot-hub-2/','/products/?q=%53witchBot','/compare/#bot','/switch/','/?q=%2553witch','/%ZZ'])
    assert.equal(neutralOfferPage(path),false);
  assert.ok(neutralOfferPage('/products/?q=hub'));
});

test('Windows scheduler blocks SwitchBot storefront before DNS. Other stores still run',async()=>{
  const hits=[];
  const fetcher=async ({url})=>{hits.push(url);return 'User-agent: *\nDisallow: /';};
  const data=await collectMarket(registry,{skipSwitchBotStore:true},now,fetcher);
  assert.ok(hits.length>0);
  for(const hit of hits) {
    const host=new URL(hit).hostname;
    assert.ok(host!=='switch-bot.com' && !host.endsWith('.switch-bot.com'));
  }
  assert.ok(data.issues.find(i=>i.part==='switchbot_written_exception_required'));
  await assert.rejects(fetchSource({url:'https://us.switch-bot.com/robots.txt'},{},fetcher),/written_exception/);
});

const feedPolicy={...grant,source:'cj',allowCJFeed:true,allowDailyStoreRead:false,storeTermsException:false};
const envFixture={CJ_COMPANY_ID:'555',CJ_TOKEN:'offline-only'};
const feedRow=(t,i)=>{
  const link='https://us.switch-bot.com/products/'+t.handle+'?variant='+t.variantId;
  return {id:'row-'+i,advertiserId:'5661292',adId:'1234',brand:'SwitchBot',isDeleted:false,condition:'NEW',
    link,title:'Sample '+t.handle,gtin:t.sku,targetCountry:'US',price:{amount:'42.12',currency:'USD'},
    lastUpdated:at(-1).toISOString(),availability:'IN_STOCK',
    linkCode:{clickUrl:'https://'+host+'/click-'+pid+'-1234?url='+encodeURIComponent(link)+'&cjsku=row-'+i}};
};
const feedResponse=rows=>async (url,opts)=>{
  assert.equal(url,'https://ads.api.cj.com/query');
  assert.equal(opts.redirect,'error');
  return Response.json({data:{shoppingProducts:{count:rows.length,totalCount:rows.length,resultList:rows}}});
};
test('Official CJ feed works without store access, drops only expired rows and validates exact GTIN',async()=>{
  const rows=store.tracked.map(feedRow);
  rows[0].lastUpdated=at(-12).toISOString();
  rows[1].availability='OUT_OF_STOCK';
  const f=await readFeed(feedPolicy,pid,envFixture,now,feedResponse(rows));
  assert.equal(f.rows.length,21);
  const batch=await collectBatch(cj,feedPolicy,pid,clock,()=>assert.fail('store request'),f);
  const view=publicOffers(batch,feedPolicy,pid,now);
  assert.equal(view.products.length,20);
  assert.equal(view.unavailable.length,1);
  assert.equal(view.products[0].observedAt,at(-12).toISOString());
  assert.equal(view.products[0].validUntil,at(12).toISOString());
  assert.equal(publicOffers(batch,feedPolicy,pid,at(12)).products.length,19);
  assert.throws(()=>publicOffers(batch,grant,pid,now));
  const bad=await readFeed(feedPolicy,pid,envFixture,now,feedResponse([{...rows[0],gtin:rows[1].gtin}]));
  assert.equal(bad.rows.length,0);
});
test('No fallback to scraping on stale CJ records, rejected credentials or lack of data rights',async()=>{
  let hits=0;
  const never=()=>{hits++;throw Error();};
  const old=store.tracked.map(feedRow).map(r=>({...r,lastUpdated:'2022-08-19T03:57:07.821Z'}));
  const stale=await readFeed(feedPolicy,pid,envFixture,now,feedResponse(old));
  assert.equal(stale.rows.length,0);
  await assert.rejects(collectBatch(cj,feedPolicy,pid,clock,never,stale));
  await assert.rejects(readFeed({...feedPolicy,allowCJFeed:false},pid,envFixture,now,never));
  await assert.rejects(readFeed(feedPolicy,pid,{},now,never));
  await assert.rejects(readFeed(feedPolicy,pid,envFixture,now,async()=>new Response(null,{status:403})));
  assert.equal(hits,0);
});

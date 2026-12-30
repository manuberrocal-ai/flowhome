import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reviewedCatalog} from '../scripts/lib/reviewed-catalog.mjs';
import {digest} from '../scripts/lib/commerce-cycle-core.mjs';
import registry from '../data/commerce-market.json' with {type:'json'};
import cycle from '../data/commerce-cycle.json' with {type:'json'};

// Synthetic inputs only. No API, no writes and no purchase requests.
function fixture(){
 const config=structuredClone(cycle), pid='1234567', binding='fixture';
 config.switchBotCJ.websiteId=pid;
 config.localProductLinks=binding;
 const t=config.switchBotCJ.templates.find(x=>x.slug==='switchbot-blind-tilt');
 const now=new Date('2026-12-30T15:00:00.000Z'),observedAt=now.toISOString(),validUntil=new Date(+now+3600000).toISOString();
 const grant={binding,status:'ready',base:'https://www.anrdoezrs.net/click-'+pid+'-15037301-1798200000000',observedAt,validUntil};
 const row={variantId:t.variantId,sku:t.sku,handle:t.handle,stock:'IN_STOCK',price:71.56,observedAt,validUntil,title:'Fixture'};
 const rights={websiteId:pid,enabled:true,source:'cj',allowPriceAndStock:true,allowCJFeed:true,allowDailyStoreRead:false,
   urlRulesReviewed:true,confirmedCreative:'15037301',evidenceRef:'test-approval',expiresAt:validUntil,approvedVariants:[t.variantId]};
 const monitor={schema:1,registry:digest(registry),binding,observedAt,validUntil,feed:{status:'complete',rows:[row]},
   account:{status:'joined',productLinks:grant,checkedAt:observedAt}};
 return {project:'.',config,rights,monitor,now};
}
test('loopback shows the correct CJ model only with a current grant and records no private fields',async()=>{
 const x=fixture(), a=await reviewedCatalog(x);
 assert.equal(a.products.length,1);assert.equal(a.products[0].price,71.56);
 assert.equal(a.products[0].slug,'switchbot-blind-tilt');assert.equal(a.products[0].currency,'USD');
 assert.equal(a.storeLinks.length,1);assert.equal(a.storeLinks[0].slug,'switchbot-hub-2');
 assert.doesNotMatch(JSON.stringify(a),/binding|account|commissionRate|Fixture|test-approval/);
 x.monitor.feed.rows[0].stock='OUT_OF_STOCK';
 const b=await reviewedCatalog(x);
 assert.equal(b.unavailable.length,1);assert.equal(b.products.length,0);
 assert.equal(b.unavailable[0].available,false);assert.ok(!('price' in b.unavailable[0]));
 assert.equal(b.storeLinks.some(l=>l.slug==='switchbot-blind-tilt'),false);
});
test('links alone confer no price or stock rights and cannot revive old or incorrect products',async()=>{
 for(const change of [
  x=>x.rights=null,x=>x.rights.allowPriceAndStock=false,x=>x.rights.approvedVariants=[],
  x=>x.rights.expiresAt=x.now.toISOString(),x=>x.rights.websiteId='88888',
  x=>x.monitor.feed.rows[0].observedAt='2022-08-19T03:57:07.821Z',
  x=>x.monitor.feed.rows[0].sku='unknown',x=>x.monitor.feed.rows[0].price=0,
  x=>x.monitor.feed.rows[0].stock='UNKNOWN',x=>x.monitor.feed.status='unavailable']){
   const x=fixture();change(x);
   const a=await reviewedCatalog(x);
   assert.equal(a.products.length+a.unavailable.length,0,String(change));assert.equal(a.storeLinks.length,2);
   assert.ok(a.storeLinks.every(l=>!('price' in l)&&!('available' in l)));
 }
});
test('expiry, revoked membership and wrong binding suppress links and offers together',async()=>{
 for(const edit of [x=>x.now=new Date(x.monitor.validUntil),x=>x.monitor.binding='invalid',x=>x.monitor.account.status='inactive']){
   const x=fixture();edit(x);const a=await reviewedCatalog(x);
   assert.equal(a.products.length+a.unavailable.length+a.storeLinks.length,0);
 }
});

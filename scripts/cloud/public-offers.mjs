import registry from '../../data/commerce-market.json' with {type:'json'};
import rights from '../../data/us-public-rights.json' with {type:'json'};
import cycle from '../../data/commerce-cycle.json' with {type:'json'};
import profiles from '../../data/market-preview.json' with {type:'json'};
import {isSwitchBotBase, isSwitchBotDestination, switchBotSlug, variantLink} from '../../src/lib/cj-switchbot-link.ts';

export const key = 'us-offers-v1';
export const store = registry.stores.find(s=>s.id==='switchbot');
export const policy = rights;
const day = 86400000;
const exactDate = s=>typeof s==='string' && Number.isFinite(Date.parse(s)) && new Date(s).toISOString()===s;
const text = s=>typeof s==='string' && s.trim() && s.length<=240 && !/[<>\p{Cc}\p{Cf}]/u.test(s);
function check(ok) { if(!ok) throw Error('offers_unconfirmed'); }

export function permitted(p,pid,now) {
  return typeof pid==='string' && /^[1-9]\d{0,17}$/.test(pid) && p?.websiteId===pid && p.enabled===true &&
    (p.source==='links'
      ? p.allowAffiliateLinks===true && p.allowCJFeed===false && p.allowDailyStoreRead===false &&
        p.allowPriceAndStock===false && p.storeTermsException===false
      : p.allowPriceAndStock===true && ((p.source==='cj' && p.allowCJFeed===true && p.allowDailyStoreRead===false) ||
         (p.source==='store' && p.storeTermsException===true && p.allowDailyStoreRead===true))) &&
    p.urlRulesReviewed===true &&
    p.confirmedCreative==='15037301' && typeof p.evidenceRef==='string' &&
    /^[a-z0-9][a-z0-9_-]{5,79}$/i.test(p.evidenceRef) && exactDate(p.expiresAt) && Date.parse(p.expiresAt)>+now &&
    Array.isArray(p.approvedVariants) && p.approvedVariants.length>0 &&
    new Set(p.approvedVariants).size===p.approvedVariants.length &&
    p.approvedVariants.every(id=>store.tracked.filter(t=>t.variantId===id).length===1);
}

// Rebuild independent editorial cards from reviewed identities. A tracking
// approval can never produce an offer, a discount or a stock claim.
function linksOnly(batch,p,now){
  const seen=new Set();
  const storeLinks=batch.rows.map(row=>{
    check(Object.keys(row).length===1 && p.approvedVariants.includes(row.id));
    const t=store.tracked.find(x=>x.variantId===row.id);
    const slug=switchBotSlug(t.handle,t.variantId);
    check(!seen.has(slug)&&t.catalogReference.replace(/^study-/,'')===slug);
    seen.add(slug);
    const matches=x=>x.variantId===t.variantId&&x.sku===t.sku&&x.handle===t.handle;
    const template=cycle.switchBotCJ.templates.find(x=>matches(x)&&x.pack===t.variant&&x.slug===slug);
    const profile=profiles.find(x=>x.storeId==='switchbot'&&matches(x)&&x.variant===t.variant);
    check(!!template||!!profile);
    const card={name:template?.name??'SwitchBot '+slug.slice(10).replace(/-/g,' ').replace(/\b[a-z]/g,c=>c.toUpperCase()),
      category:template?.category??profile?.category,purpose:template?.purpose??profile?.tip,
      conditions:template?.conditions??(t.variant==='Default Title'?'Check the package at the store.':t.variant)};
    check(Object.values(card).every(text)&&/^[a-z0-9-]+$/.test(card.category));
    const sourceUrl='https://us.switch-bot.com/products/'+t.handle+'?variant='+t.variantId;
    const url=variantLink(batch.base,sourceUrl,t.variantId);
    check(isSwitchBotDestination(slug,sourceUrl,url,true));
    return {slug,sourceUrl,url,observedAt:batch.observedAt,validUntil:batch.validUntil,card};
  });
  return {schemaVersion:1,generatedAt:now.toISOString(),products:[],unavailable:[],storeLinks};
}

// Reconstruct a public response. Never forward raw store or CJ payloads, including unknown fields.
export function publicOffers(batch,p,pid,now) {
  check(permitted(p,pid,now) && batch?.version===1 && batch.source===p.source && batch.approval===p.evidenceRef &&
    exactDate(batch.observedAt) && exactDate(batch.validUntil) && Date.parse(batch.observedAt)<=+now &&
    +now<Date.parse(batch.validUntil) && Date.parse(batch.validUntil)<=Math.min(Date.parse(batch.observedAt)+day,Date.parse(p.expiresAt)) &&
    isSwitchBotBase(batch.base,pid) && Number(batch.base.split('-').at(-1))<=Date.parse(batch.observedAt) &&
    Array.isArray(batch.rows) && batch.rows.length>0 && batch.rows.length<=p.approvedVariants.length);
  if(p.source==='links')return linksOnly(batch,p,now);
  const seen=new Set(), products=[], unavailable=[];
  for(const row of batch.rows) {
    const t=store.tracked.find(t=>t.variantId===row.id);
    check(t && p.approvedVariants.includes(row.id) && t.sku===row.sku && t.variant===row.variant && t.handle===row.handle);
    const slug=switchBotSlug(t.handle,row.id);
    check(!seen.has(slug) && t.catalogReference.replace(/^study-/,'')===slug && [row.model,row.pack].every(text));
    seen.add(slug);
    const observedAt=p.source==='cj'?row.observedAt:batch.observedAt;
    const validUntil=p.source==='cj'?row.validUntil:batch.validUntil;
    check(exactDate(observedAt) && exactDate(validUntil) && Date.parse(observedAt)<=Date.parse(batch.observedAt) &&
      Date.parse(validUntil)<=Math.min(Date.parse(batch.validUntil),Date.parse(observedAt)+day));
    if(Date.parse(validUntil)<=+now) continue;
    const info={slug,model:row.model,pack:row.pack,observedAt,validUntil};
    if(row.available===false) {
      check(!Object.hasOwn(row,'cents'));
      unavailable.push({...info,available:false});
      continue;
    }
    const sourceUrl='https://us.switch-bot.com/products/'+t.handle+'?variant='+row.id;
    const url=variantLink(batch.base,sourceUrl,row.id);
    check(row.available===true && Number.isSafeInteger(row.cents) && row.cents>0 && row.cents<=10000000 &&
      [row.name,row.category,row.purpose,row.conditions].every(text) && /^[a-z0-9-]+$/.test(row.category) &&
      isSwitchBotDestination(slug,sourceUrl,url,true));
    products.push({...info,name:row.name,category:row.category,purpose:row.purpose,conditions:row.conditions,
      brand:'SwitchBot',store:'SwitchBot',price:row.cents/100,currency:'USD',sourceUrl,url,affiliate:true,
      featured:false,switchBotDirect:true});
  }
  return {schemaVersion:1,generatedAt:now.toISOString(),products,unavailable};
}

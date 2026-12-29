import { fresh, productKey } from './commerce-cycle-core.mjs';
import { storeProof } from './commerce-market.mjs';
import { previewSwitchBot } from './switchbot-preview.mjs';
import { previewMarket } from './market-preview.mjs';
import { isSwitchBotBase, isSwitchBotDestination, switchBotSlug, variantLink } from '../../src/lib/cj-switchbot-link.ts';

// Private projection. Price and availability come only from the US store.
// A link grant authorizes the destination change only. It cannot grant publication.
export function switchBotStore(state,config,registry,profiles,now) {
  const result={products:[],unavailable:[],status:'disabled'};
  const c=config.switchBotCJ;
  if(!config.localProductLinks || c?.enabled!==false || c.advertiserId!=='5661292')return result;
  const account=state.cjAccount, grant=account?.productLinks, market=state.market;
  result.status='unconfirmed';
  if(!market?.checked || account?.status!=='joined' || grant?.status!=='ready' ||
     grant.binding!==config.localProductLinks || account.checkedAt!==grant.observedAt ||
     grant.observedAt!==market.observedAt || !fresh(grant,now,config.maxOfferHours) ||
     !/^[1-9]\d{0,17}$/.test(c.websiteId??'') || !isSwitchBotBase(grant.base,c.websiteId))return result;
  const tracked=registry?.stores?.find(s=>s.id==='switchbot' && s.host==='us.switch-bot.com' && s.brand==='SwitchBot')?.tracked;
  if(!Array.isArray(tracked) || registry.market!=='US')return result;
  const primary=previewSwitchBot(state,config,registry,now);
  const studies=previewMarket(state,registry,profiles,now).filter(p=>p.merchant==='SwitchBot');
  result.status='ready';
  for(const p of [...primary,...studies]) {
    const slug=p.slug.replace(/^study-/,'');
    const t=tracked.find(t=>t.catalogReference===p.slug && switchBotSlug(t.handle,t.variantId)===slug);
    if(!t || tracked.filter(x=>x.sku===t.sku || x.catalogReference===p.slug || x.variantId===t.variantId).length!==1)continue;
    const r=market.references.find(r=>r.storeId==='switchbot' && r.variantId===t.variantId);
    if(!r || r.catalogReference!==p.slug || r.observedAt!==grant.observedAt || r.sku!==t.sku ||
       r.variant!==t.variant || r.handle!==t.handle || r.storeProof!==storeProof(r) ||
       !fresh(r,now,config.maxOfferHours) || !Number.isSafeInteger(Math.round(r.price*100)) ||
       r.price!==Math.round(r.price*100)/100 || r.price>100000)continue;
    const source=p.merchant?p.card:c.templates.find(item=>item.slug===slug);
    if(!source || (p.merchant && (Object.hasOwn(state.catalogIdentities,slug) ||
        Object.values(state.catalogIdentities).includes(productKey('SwitchBot',p.model)))) ||
        result.products.some(v=>v.slug===slug))continue;
    const validUntil=new Date(Math.min(Date.parse(grant.validUntil),Date.parse(p.validUntil),
      Date.parse(grant.observedAt)+config.maxOfferHours*3600000)).toISOString();
    const base={slug,model:p.model,pack:p.pack,observedAt:r.observedAt,validUntil};
    if(!p.available) {
      result.unavailable.push({...base,available:false,...(p.card?{card:p.card}:{})});
      continue;
    }
    const url=variantLink(grant.base,r.url,r.variantId);
    if(p.url!==r.url || !isSwitchBotDestination(slug,r.url,url,true))continue;
    result.products.push({...base,name:source.name,category:source.category,purpose:source.purpose,
      conditions:source.conditions||'Confirm the selected option at SwitchBot US.',brand:'SwitchBot',
      store:'SwitchBot',price:r.price,currency:'USD',sourceUrl:r.url,url,affiliate:true,featured:false,
      switchBotDirect:true});
  }
  return result;
}

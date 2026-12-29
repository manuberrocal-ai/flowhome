import { digest, fresh, productKey } from './commerce-cycle-core.mjs';

// Only the opt-in, loopback preview sees these observations. They cannot become
// affiliate offers, feed the quiz budget, or affect the public ranking.
export function previewSwitchBot(state, config, registry, now) {
  const cj=config.switchBotCJ;
  const market=state.market;
  if(cj?.enabled!==false || !Array.isArray(cj.templates) || !market?.checked ||
     !Array.isArray(market.references) || registry?.market!=='US' || market.fingerprint!==digest(registry)) return [];
  const store=registry.stores?.find(s=>s.id==='switchbot' && s.host==='us.switch-bot.com' && s.brand==='SwitchBot');
  if(!store?.tracked || !state.catalogIdentities) return [];
  return cj.templates.flatMap(t=>{
    const key=productKey('SwitchBot',t.model);
    const existing=Object.hasOwn(state.catalogIdentities,t.slug);
    // Only explicitly reviewed templates may create private cards. Never
    // take over a static slug or duplicate a model under another slug.
    if(existing ? state.catalogIdentities[t.slug]!==key :
      t.previewCard!==true || Object.values(state.catalogIdentities).includes(key) ||
      ![t.name,t.category,t.purpose,t.conditions].every(s=>typeof s==='string' && s.trim())) return [];
    if(!/^[a-z0-9-]+$/.test(t.slug) || !/^[a-z0-9-]+$/.test(t.handle) ||
       !Number.isSafeInteger(t.variantId) || t.variantId<1 || !t.pack || !t.sku || !t.model ||
       cj.templates.filter(p=>p.slug===t.slug||p.variantId===t.variantId||p.sku===t.sku||
         productKey('SwitchBot',p.model)===key).length!==1) return [];
    const tracked=store.tracked.find(p=>p.catalogReference===t.slug && p.handle===t.handle &&
      p.variantId===t.variantId && p.sku===t.sku && p.variant===t.pack);
    if(!tracked) return [];
    const matches=market.references.filter(r=>r.storeId===store.id &&
      (r.variantId===t.variantId || r.sku===t.sku || r.catalogReference===t.slug));
    if(matches.length!==1) return [];
    const [r]=matches;
    const url='https://us.switch-bot.com/products/'+t.handle+'?variant='+t.variantId;
    if(r.url!==url || r.variantId!==t.variantId || r.handle!==t.handle || r.catalogReference!==t.slug ||
       r.sku!==t.sku || r.variant!==t.pack || r.store!=='SwitchBot' || r.market!=='US' || r.currency!=='USD' ||
       r.directCheck!==true || typeof r.available!=='boolean' || !Number.isFinite(r.price) || r.price<=0 ||
       !fresh(r,now,config.maxOfferHours)) return [];
    const validUntil=new Date(Math.min(Date.parse(r.validUntil),Date.parse(r.observedAt)+config.maxOfferHours*3600000)).toISOString();
    return [{slug:t.slug,model:t.model,pack:t.packLabel||t.pack,available:r.available,observedAt:r.observedAt,validUntil,
      ...(existing?{}:{card:{name:t.name,category:t.category,purpose:t.purpose,conditions:t.conditions}}),
      ...(r.available?{price:r.price,currency:'USD',url}:{})}];
  });
}

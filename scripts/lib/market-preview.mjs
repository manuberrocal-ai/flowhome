import { digest, fresh } from './commerce-cycle-core.mjs';
import { switchBotSlug } from '../../src/lib/cj-switchbot-link.ts';

// Restricted to loopback. Never turn a discovery into an approved commercial offer.
const stores = new Map([['switchbot',['SwitchBot','us.switch-bot.com']],['levoit',['Levoit','levoit.com']],['wyze',['Wyze','www.wyze.com']]]);
export function previewMarket(state,registry,profiles,now) {
  const m=state.market;
  if(!registry?.reviewUSCollections || !m?.checked || m.fingerprint!==digest(registry) ||
    !Array.isArray(m.references) || !Array.isArray(profiles) || !state.catalogIdentities) return [];
  return profiles.flatMap(t=>{
    const store=stores.get(t.storeId);
    if(!store || !/^[a-z0-9-]+$/.test(t.handle) || !Number.isSafeInteger(t.variantId) || t.variantId<1 ||
      !t.sku || !t.variant || !t.tip || !t.category || profiles.filter(p=>p.handle===t.handle &&
        (t.storeId!=='switchbot' || p.variantId===t.variantId)).length!==1) return [];
    const slug='study-'+(t.storeId==='switchbot'?switchBotSlug(t.handle,t.variantId):t.handle);
    const matches=m.references.filter(r=>r.storeId===t.storeId && (r.sku===t.sku || r.variantId===t.variantId));
    const [r]=matches;
    const url='https://'+store[1]+'/products/'+t.handle+'?variant='+t.variantId;
    if(matches.length!==1 || r.store!==store[0] || (r.catalogReference && !(t.storeId==='switchbot' && r.catalogReference===slug)) || r.directCheck!==true ||
      r.market!=='US' || r.currency!=='USD' || r.variantId!==t.variantId || r.sku!==t.sku || r.variant!==t.variant ||
      r.url!==url || r.handle!==t.handle || !r.name || !Number.isFinite(r.price) || r.price<=0 ||
      typeof r.available!=='boolean' || !fresh(r,now,24)) return [];
    if(Object.hasOwn(state.catalogIdentities,slug)) return [];
    return [{slug,model:r.name,merchant:r.store,pack:r.variant==='Default Title'?'Standard model':r.variant,
      observedAt:r.observedAt,validUntil:r.validUntil,available:r.available,
      card:{name:r.name,category:t.category,purpose:t.tip,conditions:''},
      ...(r.available?{price:r.price,currency:'USD',url}:{})}];
  });
}

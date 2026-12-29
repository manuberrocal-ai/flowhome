import { digest, fresh, productKey, publicCatalog } from './commerce-cycle-core.mjs';
import { switchBotCatalog } from './switchbot-cj.mjs';
import { switchBotStore } from './switchbot-store.mjs';

const items=(market,storeId)=>(market?.references??[]).filter(r=>r.storeId===storeId && r.directCheck===true);
const variantKey=r=>JSON.stringify([r.handle,r.variantId,r.sku,r.variant]);
const exact=(t,r)=>t.handle===r.handle && t.variantId===r.variantId && t.sku===r.sku && t.pack===r.variant;

// Only keep the changes, not previous prices. An exception, missing item or
// collection rotation is never treated as evidence that a product sold out.
export function switchBotChanges(before,after) {
  return storeChanges(before,after,'switchbot');
}

export function storeChanges(before,after,storeId) {
  const previous=new Map(items(before,storeId).map(r=>[variantKey(r),r]));
  const current=items(after,storeId);
  const baseline=before?.checked && before.fingerprint===after.fingerprint && previous.size>0 && before.observedAt<after.observedAt &&
    !before.issues?.some(i=>i.source===storeId || i.source==='market');
  const changes=[];
  if(baseline) for(const r of current) {
    const old=previous.get(variantKey(r));
    if(!old) { changes.push({variantId:r.variantId,kind:'first_seen'}); continue; }
    if(r.available!==old.available) changes.push({variantId:r.variantId,kind:r.available?'back':'sold_out'});
    if(r.available && old.available && r.price!==old.price) changes.push({variantId:r.variantId,kind:r.price<old.price?'lower':'higher'});
  }
  return {comparedWith:baseline?before.observedAt:null,changes};
}

export function switchBotReport(state,config,market,evaluated,now,registry,profiles=[]) {
  const direct=switchBotStore(state,config,registry,profiles,now);
  const c=config.switchBotCJ;
  const feed=state.switchBotCJ;
  const {checks}=switchBotCatalog(state,c,now);
  const listings=evaluated.filter(e=>e.view?.store==='SwitchBot' && e.view.affiliate===true);
  const visible=new Set(listings.map(e=>e.slug));
  const snapshot=market.rows.filter(r=>r.storeId==='switchbot' && r.directCheck===true);
  const templates=c?.templates??[];
  const rows=snapshot.map(r=>{
    const t=templates.find(t=>exact(t,r));
    const check=t && checks.find(x=>x.slug===t.slug);
    const linked=direct.products.some(p=>p.sourceUrl===r.url);
    const reason=linked?'local_link':!t?'discovery':visible.has(t.slug)?'listed':check?.reason==='matched'?'editorial_hold':check?.reason??'waiting';
    const changes=(state.switchBotChanges?.changes??[]).filter(v=>v.variantId===r.variantId).map(v=>v.kind);
    return {name:r.name,variant:r.variant,variantId:r.variantId,sku:r.sku,slug:t?.slug??null,
      price:r.price,available:r.available,observedAt:r.observedAt,validUntil:r.validUntil,url:r.url,
      inCatalog:!!r.catalogReference,reason,changes};
  });
  const fixed=registry?.stores?.find(s=>s.id==='switchbot')?.tracked??templates;
  const missing=fixed.filter(t=>!snapshot.some(r=>r.handle===t.handle && r.variantId===t.variantId &&
    r.sku===t.sku && r.variant===(t.variant??t.pack))).map(t=>t.handle);
  return {status:feed?.status??'disabled',fetched:feed?.fetched??0,rejected:feed?.rejected??0,
    candidates:(feed?.items??[]).filter(r=>fresh(r,now,config.maxOfferHours)).map(({productId,title,variantId,price,available,validUntil,stock})=>
      ({productId,title,variantId,price,available,validUntil,stock})),
    checks,rows,missing,listings:listings.length,comparedWith:state.switchBotChanges?.comparedWith??null,
    summary:{tracked:fixed.length,verified:rows.length,matched:fixed.length-missing.length,
      localLinks:direct.products.length,linkStatus:direct.status,
      inStock:rows.filter(r=>r.available).length,unverified:missing.length,
      changes:rows.filter(r=>r.changes.length).length,review:checks.filter(r=>r.reason==='review_required').length}};
}

// Same-origin runtime contract. This view is derived at request time. Neither
// the local report, the CJ response nor a static build is a delivery source.
export function switchBotDelivery(state,config,registry,now,{internal=false}={}) {
  const empty={schemaVersion:1,generatedAt:now.toISOString(),products:[],unavailable:[]};
  const c=config.switchBotCJ;
  if(!c?.enabled || (!internal && c.deliveryEnabled!==true) || !state.market?.checked ||
     registry?.market!=='US' || state.market.fingerprint!==digest(registry)) return empty;
  const store=registry.stores.find(s=>s.id==='switchbot' && s.host==='us.switch-bot.com' && s.brand==='SwitchBot');
  if(!store) return empty;
  const tracked=(slug,model)=> {
    const t=c.templates.find(t=>t.slug===slug && t.model===model);
    return !!t && store.tracked.some(r=>r.catalogReference===t.slug && exact(t,r)) &&
      state.market.references.some(r=>r.storeId==='switchbot' && r.store==='SwitchBot' && exact(t,r) &&
        r.url==='https://us.switch-bot.com/products/'+t.handle+'?variant='+t.variantId);
  };
  const products=publicCatalog(state,config,now).products.filter(p=>p.affiliate===true && p.store==='SwitchBot' &&
    p.brand==='SwitchBot' && tracked(p.slug,p.model) && fresh(p,now,config.maxOfferHours));
  const unavailable=switchBotCatalog(state,c,now).unavailable.filter(p=>{
    const approval=c.approved.find(a=>a.slug===p.slug);
    return tracked(p.slug,p.model) && state.catalogIdentities?.[p.slug]===productKey('SwitchBot',p.model) &&
      Number.isFinite(approval?.editorialConfidence) && approval.editorialConfidence>=config.minEditorialConfidence &&
      approval.editorialConfidence<=1 && ['primary','accessory'].includes(approval.role) &&
      !config.approvedProducts.some(a=>a.slug===p.slug) && fresh(p,now,config.maxOfferHours);
  });
  return {...empty,products,unavailable};
}

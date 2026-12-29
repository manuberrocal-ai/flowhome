import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {digest,fresh,productKey} from './commerce-cycle-core.mjs';
import {switchBotStore} from './switchbot-store.mjs';
import {roomSales,roomTerms} from './room-sale.mjs';
import {previewMarket} from './market-preview.mjs';
import {isSwitchBotBase,isSwitchBotDestination,switchBotSlug,variantLink} from '../../src/lib/cj-switchbot-link.ts';

export async function readMonitor(project) {
  try {
    const snapshot=JSON.parse(await readFile(resolve(project,'reports/commerce/cj-monitor.local.json'),'utf8'));
    return digest(snapshot.data)===snapshot.checksum?snapshot.data:{};
  }catch(e){return e.code==='ENOENT'?null:{};}
}

function current(data,config,registry,now){
  return data?.schema===1 && data.binding===config.localProductLinks && data.registry===digest(registry) &&
    fresh(data,now,24) && Date.parse(data.validUntil)<=Date.parse(data.observedAt)+86400000;
}

export function marketCards(data,state,config,registry,profiles,now) {
  if(!current(data,config,registry,now)||!Array.isArray(data.other))return null;
  return previewMarket({...state,market:{checked:true,fingerprint:digest(registry),references:data.other}},
    registry,profiles.filter(p=>p.storeId!=='switchbot'),now);
}

// Project the last *still valid* store observations and new CJ observations
// independently. Never renew a price timestamp just because CJ renewed a link.
export async function projectCJ(project,data,state,config,registry,profiles,now) {
  const store=switchBotStore(state,config,registry,profiles,now);
  if(data===null) return {...store,report:roomSales(store.products,await roomTerms(project),state,config,now)};
  const account=data?.account,grant=account?.productLinks,cj=config.switchBotCJ;
  const blocked={status:'unconfirmed',products:[],unavailable:[],links:[],report:{status:'unconfirmed',rows:[]}};
  if(!current(data,config,registry,now)||!config.localProductLinks||cj.enabled!==false||
    account?.status!=='joined'||grant?.status!=='ready'||grant.binding!==config.localProductLinks||
    grant.observedAt!==data.observedAt||account.checkedAt!==data.observedAt||!fresh(grant,now,24)||
    !isSwitchBotBase(grant.base,cj.websiteId))return blocked;
  const tracked=registry.stores.find(s=>s.id==='switchbot'&&s.host==='us.switch-bot.com')?.tracked;
  if(!Array.isArray(tracked)||registry.market!=='US'||cj.advertiserId!=='5661292'||
     !/^[1-9]\d{0,17}$/.test(cj.websiteId??''))return blocked;
  const updates=data.feed?.status==='complete'?data.feed.rows:[];
  if(!Array.isArray(updates)||new Set(updates.map(r=>r.variantId)).size!==updates.length)return blocked;
  const products=[],unavailable=[],references=[],links=[];
  for(const t of tracked) {
    const slug=switchBotSlug(t.handle,t.variantId);
    if(t.catalogReference.replace(/^study-/,'')!==slug)continue;
    const url='https://us.switch-bot.com/products/'+t.handle+'?variant='+t.variantId;
    const link=variantLink(grant.base,url,t.variantId);
    if(!isSwitchBotDestination(slug,url,link,true))continue;
    // A current CJ tracking grant can outlive a price. This record has no
    // offer, inventory claim or rank and is exposed only in the private preview.
    const card=cj.templates.find(p=>p.slug===slug&&p.variantId===t.variantId&&p.handle===t.handle&&p.sku===t.sku&&p.pack===t.variant);
    const profile=profiles.find(p=>p.storeId==='switchbot'&&p.variantId===t.variantId&&p.handle===t.handle&&p.sku===t.sku&&p.variant===t.variant);
    if(!card&&!profile)continue;
    if(tracked.filter(p=>p.variantId===t.variantId||p.sku===t.sku||p.catalogReference===t.catalogReference).length!==1)continue;
    const known=state.catalogIdentities??{};
    if(Object.hasOwn(known,slug)&&(!card||known[slug]!==productKey('SwitchBot',card.model)))continue;
    const label=card?.name??('SwitchBot '+slug.replace(/^switchbot-/,'').split('-').map(s=>s[0].toUpperCase()+s.slice(1)).join(' '));
    const infoCard={name:label,category:card?.category??profile?.category,purpose:card?.purpose??profile?.tip,
      conditions:card?.packLabel??(t.variant==='Default Title'?'Standard model':t.variant)};
    if(Date.parse(grant.validUntil)<=Date.parse(grant.observedAt)+86400000)
      links.push({slug,sourceUrl:url,url:link,observedAt:grant.observedAt,card:infoCard,
        validUntil:new Date(Math.min(Date.parse(data.validUntil),Date.parse(grant.validUntil))).toISOString()});
    const newer=updates.find(r=>r.variantId===t.variantId);
    const old=store.products.find(p=>p.slug===slug);
    const out=store.unavailable.find(p=>p.slug===slug);
    if(!newer){
      if(out)unavailable.push(out);
      if(old && old.sourceUrl===url) {
        products.push({...old,url:link,validUntil:new Date(Math.min(Date.parse(old.validUntil),Date.parse(grant.validUntil))).toISOString()});
        references.push(...state.market.references.filter(r=>r.storeId==='switchbot'&&r.variantId===t.variantId));
      }
      continue;
    }
    if(newer.handle!==t.handle||newer.sku!==t.sku||!fresh(newer,now,24)||
       !Number.isFinite(newer.price)||newer.price<=0||newer.price>100000||Math.round(newer.price*100)/100!==newer.price)continue;
    const model=card?.model??newer.title;
    if(typeof model!=='string'||!model.trim()||model.length>200||/[\p{Cc}<>]/u.test(model))continue;
    if(Object.hasOwn(known,slug)?!card||known[slug]!==productKey('SwitchBot',model):
      (card&&card.previewCard!==true)||Object.values(known).includes(productKey('SwitchBot',model)))continue;
    const validUntil=new Date(Math.min(Date.parse(newer.observedAt)+86400000,Date.parse(newer.validUntil),Date.parse(grant.validUntil))).toISOString();
    const info={slug,model,pack:card?.packLabel??(t.variant==='Default Title'?'Standard model':t.variant),observedAt:newer.observedAt,validUntil};
    const details={name:card?.name??model,purpose:card?.purpose??profile?.tip,category:card?.category??profile?.category,
      conditions:card?.conditions||'Confirm the selected option at SwitchBot US.'};
    if(newer.stock==='OUT_OF_STOCK')unavailable.push({...info,available:false,card:details});
    if(newer.stock!=='IN_STOCK')continue;
    products.push({...info,...details,store:'SwitchBot',brand:'SwitchBot',currency:'USD',price:newer.price,sourceUrl:url,url:link,
      switchBotDirect:true,affiliate:true,featured:false});
    references.push({...t,...info,url,storeId:'switchbot',cjFeed:true,price:newer.price,available:true});
  }
  const report=roomSales(products,data.terms,{cjAccount:account,market:{references}},config,now);
  return {status:'ready',products,unavailable,report,
    links:links.filter(l=>!unavailable.some(p=>p.slug===l.slug)&&!updates.some(p=>p.stock==='OUT_OF_STOCK'&&
      switchBotSlug(p.handle,p.variantId)===l.slug))};
}

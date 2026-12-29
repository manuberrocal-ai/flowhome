// Public US storefront observations. A reference is never an affiliate offer.
import { digest, ingestEnvelope } from './commerce-cycle-core.mjs';

const DAY = 86400000;
const stores = new Map([
  ['switchbot','us.switch-bot.com'], ['wyze','www.wyze.com'], ['levoit','levoit.com'],
  ['august','august.com'], ['aqara','us.aqara.com'], ['yale','shopyalehome.com']
]);
const programs = {
  switchbot: ['https://us.switch-bot.com/pages/switchbot-affiliate-program', 'standard', /Default Commission For New Publishers Commission Tier Incentive (\d{1,2}(?:\.\d+)?)% /i],
  levoit: ['https://levoit.com/pages/affiliates', 'ceiling', /Earn up to (\d{1,2}(?:\.\d+)?)% commission on every qualifying sale/i],
  wyze: ['https://www.wyze.com/pages/wyze-insiders', 'ceiling', /earn up to (\d{1,2}(?:\.\d+)?)% when your fans buy eligible items/i]
};
const identifier = value => typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,139}$/.test(value);
const simple = value => typeof value === 'string' && value.trim() && value.length <= 180 && !/[<>\p{Cc}\p{Cf}]/u.test(value);
const validId = n => Number.isSafeInteger(n) && n > 0;
const timestamp = value => Date.parse(value);
const active = (row,now) => timestamp(row.observedAt) <= +now && +now < Math.min(timestamp(row.validUntil),timestamp(row.observedAt)+DAY);
const error = (reason) => { throw new Error(reason); };

export function validateMarket(config) {
  if (config?.schemaVersion !== 1 || config.market !== 'US' || !Array.isArray(config.stores)
    || !validId(config.collectionLimit) || config.collectionLimit>24) error('market_invalid');
  const seen = new Set();
  for (const s of config.stores) {
    if (!stores.has(s.id) || stores.get(s.id)!==s.host || seen.has(s.id) || !simple(s.brand)
      || (s.collection !== null && !identifier(s.collection)) || !Array.isArray(s.tracked) || s.tracked.length>(s.id==='switchbot'?24:12)) error('market_store_invalid');
    seen.add(s.id);
    for (const t of s.tracked) {
      const path=s.host+'/'+t.handle;
      const key=path==='us.switch-bot.com/switchbot-keypad-touch' && t.variantId===43240396652777 ? path+'/keypad' : path;
      if (!identifier(t.handle) || !identifier(t.catalogReference) || !simple(t.sku) || !simple(t.variant)
        || !validId(t.variantId) || seen.has(t.variantId) || seen.has(key)) error('market_mapping_invalid');
      seen.add(t.variantId); seen.add(key);
    }
  }
  return config;
}

// Limit to the published, canonical US store, not a localized page or a redirect.
export function verifyStorefront(html,url) {
  const canonical = html.match(/<link\b[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)["'][^>]*>/i)?.[1];
  const country = html.match(/\bShopify\.country\s*=\s*"([^"]+)"/)?.[1];
  const currency = html.match(/\bShopify\.currency\s*=\s*\{\s*"active"\s*:\s*"([^"]+)"/)?.[1];
  if (canonical!==url || country!=='US' || currency!=='USD') error('wrong_market_currency_or_url');
}

// Bind the independent product-page confirmation to this exact store observation.
export const storeProof=r=>digest([r.url,r.sku,r.variant,r.price,r.available,r.currency,r.observedAt,r.validUntil]);

export function confirmedSwitchBotOffer(html,row,now) {
  try {
    const offers=[];
    for(const [,body] of html.matchAll(/<script\b[^>]*\btype=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){
      const product=JSON.parse(body);
      if(product?.['@type']==='Product') offers.push(...[product.offers].flat());
    }
    const matches=offers.filter(o=>o?.url===row.url || o?.sku===row.sku);
    const [o]=matches;
    const pack=o?.name?.replaceAll('&quot;','"')??'Default Title';
    return matches.length===1 && o['@type']==='Offer' && o.seller?.name==='SwitchBot US' &&
      o.url===row.url && o.sku===row.sku && pack===row.variant && o.priceCurrency==='USD' &&
      typeof o.price==='string' && /^\d{1,6}\.\d{2}$/.test(o.price) && o.price===row.price.toFixed(2) &&
      /^https?:\/\/schema\.org\/NewCondition$/.test(o.itemCondition) &&
      (row.available ? /^https?:\/\/schema\.org\/InStock$/ : /^https?:\/\/schema\.org\/OutOfStock$/).test(o.availability) &&
      (o.priceValidUntil==null || (/^\d{4}-\d\d-\d\d$/.test(o.priceValidUntil) &&
        timestamp(o.priceValidUntil+'T00:00:00Z')>+now));
  } catch { return false; }
}

export function publicPlan(id, html) {
  const [url,kind,pattern] = programs[id];
  const text=html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,' ').replace(/<[^>]+>/g,' ').replace(/&nbsp;|\s/g,' ').replace(/ +/g,' ');
  const pct=Number(text.match(pattern)?.[1]);
  if (!(pct>0 && pct<=25)) error('program_terms_not_recognized');
  return {url,kind,pct};
}

function parseReference(store,product,variant,tracked,collection,now) {
  if (!identifier(product.handle) || !simple(product.title) || !simple(variant.title) || !simple(variant.sku)
    || !validId(variant.id) || typeof variant.available !== 'boolean') error('bad_identity_or_stock');
  const raw = variant.price;
  // Shopify Ajax Product uses integer subunits. Collection JSON uses decimal strings.
  const cents = tracked ? raw : typeof raw==='string' && /^\d{1,6}\.\d{2}$/.test(raw) ? Number(raw.replace('.','')) : null;
  if (!validId(cents) || cents > 10000000) error('bad_amount');
  return {
    storeId:store.id, store:store.brand, market:'US', handle:product.handle,
    sku:variant.sku, variantId:variant.id, variant:variant.title, name:product.title,
    catalogReference:tracked?.catalogReference ?? null, collection, currency:'USD',
    price:cents/100, available:variant.available, observedAt:now.toISOString(),
    validUntil:new Date(+now+DAY).toISOString(), url:'https://'+store.host+'/products/'+product.handle+'?variant='+variant.id
  };
}

export function trackedReference(store,tracked,product,now) {
  const options = Array.isArray(product.variants) ? product.variants.filter(v=>v.id===tracked.variantId || v.sku===tracked.sku) : [];
  if (tracked.handle!==product.handle || options.length!==1 || options[0].id!==tracked.variantId ||
    options[0].sku!==tracked.sku || options[0].title!==tracked.variant) error('variant_mismatch');
  return parseReference(store,product,options[0],tracked,null,now);
}

// Apply relevant storefront exclusions. Do not follow authentication or challenge pages.
export function allowsMarketRead(robots, url) {
  const path = new URL(url).pathname + new URL(url).search;
  if (!/^user-agent\s*:/im.test(robots)) return false;
  let group = [], hadRule = false;
  for (const line of robots.split(/\r?\n/)) {
    const parts = line.split('#')[0].trim().match(/^([\w-]+):\s*(.*)$/);
    if (!parts) continue;
    const name=parts[1].toLowerCase(), value=parts[2].trim();
    if (name==='user-agent') {
      if (hadRule) group=[];
      group.push(value.toLowerCase()); hadRule=false; continue;
    }
    hadRule=true;
    if (!value || name!=='disallow' || !group.some(g=>g==='*' || g==='flowhomelocalresearch')) continue;
    const match = value.replace(/\$$/,'').split('*');
    let pos=0;
    if (!path.startsWith(match[0])) continue;
    if (match.every(fragment=>{const index=path.indexOf(fragment,pos); pos=index+fragment.length;return index>=0;})
      && (!value.endsWith('$') || pos===path.length)) return false;
  }
  return true;
}

export async function collectMarket(config, cycle, now, fetcher, history={}) {
  validateMarket(config);
  const seen=new Map(), references=[], issues=[], plans={}, outcomes=[];
  const get=async (url,kind)=>{
    const origin=new URL(url).origin;
    const read=(path,type,max)=>fetcher({url:path,kind:type},{...cycle,maxFeedBytes:max});
    if (!seen.has(origin)) seen.set(origin,read(origin+'/robots.txt','store-policy',160000));
    if (!allowsMarketRead(await seen.get(origin),url)) error('read_not_allowed');
    return read(url,kind,kind==='store-page'?2600000:cycle.maxFeedBytes);
  };
  for (const s of config.stores) {
    const before=references.length, fail=(part)=>issues.push({source:s.id,part});
    if(s.id==='switchbot' && cycle.skipSwitchBotStore===true) {
      fail('switchbot_written_exception_required');
      outcomes.push({store:s.id,read:0,issues:1});
      continue;
    }
    const base='https://'+s.host;
    if (s.application) {
      const a=s.application;
      if (s.id==='switchbot' && a.channel==='CJ' && a.advertiserId==='5661292' && a.url==='https://public.cj.com/signup/publisher?advertiserId=5661292'
        && a.pct===6 && timestamp(a.observedAt)<=+now && +now<timestamp(a.validUntil)) {
        plans[s.id]={url:a.url,kind:'application',pct:a.pct,channel:a.channel,validUntil:a.validUntil};
      } else fail('review_application_terms');
    } else if (programs[s.id]) {
      try { plans[s.id]=publicPlan(s.id,await get(programs[s.id][0],'store-page')); }
      catch { fail('program_unavailable'); }
    }
    const pool = new Map(), duplicates = new Set();
    const collection = s.collection ? base+'/collections/'+s.collection : null;
    if (collection) {
      try {
        const html=await get(collection,'store-page');
        verifyStorefront(html,collection);
        if (!/<title[^>]*>[^<]*\bbest[\s-]*sell(?:er|ing)/i.test(html)) error('missing_collection_title');
        const data=JSON.parse(await get(collection+'/products.json?limit='+config.collectionLimit,'store-json'));
        if (!Array.isArray(data.products) || !data.products.length || data.products.length>config.collectionLimit) error('bad_collection');
        for (const p of data.products) {
          if (!identifier(p?.handle) || !Array.isArray(p.variants)) { fail('invalid_collection_row'); continue; }
          if (pool.has(p.handle)) duplicates.add(p.handle);
          pool.set(p.handle,p);
        }
        for (const handle of duplicates) { pool.delete(handle); fail('duplicate_collection_item'); }
      } catch { fail('collection_unavailable'); }
    }
    const pages=new Map();
    const pageFor=async handle=>{
      const url=base+'/products/'+handle;
      const page=await get(url,'store-page');
      verifyStorefront(page,url);
      const product=JSON.parse(await get(url+'.js','store-json'));
      return {page,product};
    };
    for (const t of s.tracked) {
      const item=pool.get(t.handle);
      try {
        if(!pages.has(t.handle))pages.set(t.handle,pageFor(t.handle));
        const {page,product}=await pages.get(t.handle);
        const row=trackedReference(s,t,product,now);
        if(s.id==='switchbot' && t.handle==='switchbot-keypad-touch' && t.variantId===43240396652777 &&
           row.variant==='Keypad')row.name='SwitchBot Keypad';
        if(s.id==='switchbot' && cycle.localProductLinks) {
          if(!confirmedSwitchBotOffer(page,row,now)) error('unconfirmed_storefront');
          row.storeProof=storeProof(row);
        }
        if (item) {
          const match=item.variants.find(v=>v.id===row.variantId && v.sku===row.sku);
          if (!match || match.available!==row.available || match.price!==row.price.toFixed(2)) error('conflicting_listing');
          row.collection=collection;
        }
        references.push({...row,directCheck:true});
      } catch { fail('unverified_'+t.catalogReference); }
    }
    for(const t of s.tracked)pool.delete(t.handle); // Never reintroduce a conflicting package via discovery.
    for (const p of pool.values()) {
      // Deliberately observe just the first displayed variant. No minimum across bundles.
      try { references.push(parseReference(s,p,p.variants[0],null,collection,now)); }
      catch { fail('invalid_collection_variant'); }
    }
    outcomes.push({store:s.id,read:references.length-before,issues:issues.filter(i=>i.source===s.id).length});
  }
  const unique = references.filter((r,_,all)=>all.filter(i=>r.storeId===i.storeId && (r.sku===i.sku || r.variantId===i.variantId)).length===1);
  if (unique.length!==references.length) issues.push({source:'market',part:'ambiguous_sku'});
  const market={observedAt:now.toISOString(), fingerprint:digest(config), references:unique, plans, outcomes, issues};
  // Check the chosen variants against the product endpoint as well. No substitution
  // with other bundles if the collection is stale or the first variant disappeared.
  // Give the SwitchBot collection its own bounded budget. A new product or a
  // sold-out one also needs a direct check, even if it never makes the shortlist.
  const reviewAll=config.reviewUSCollections===true;
  for (let attempts=0; attempts<(reviewAll?3*config.collectionLimit:12+config.collectionLimit); attempts++) {
    const presence=updatePresence(history.marketPresence,market,now);
    const pending=marketReport({...history,market,marketPresence:presence},cycle,now).shortlist;
    const r=market.references.find(x=>!x.directCheck && (reviewAll || x.storeId==='switchbot' || pending.some(p=>p.url===x.url) ||
      cycle.approvedProducts.some(p=>Object.values(p.stores??{}).some(t=>t.variantId===x.variantId && t.sku===x.sku))));
    if (!r) break;
    try {
      const s=config.stores.find(s=>s.id===r.storeId);
      const url='https://'+s.host+'/products/'+r.handle;
      const match=trackedReference(s,r,JSON.parse(await get(url+'.js','store-json')),now);
      if (match.price!==r.price || match.available!==r.available) error('offer_changed');
      r.directCheck=true;
    } catch {
      market.references=market.references.filter(x=>x!==r);
      issues.push({source:r.storeId,part:'product_recheck_failed'});
    }
  }
  market.checked=true;
  for (const o of outcomes) {
    o.read=market.references.filter(r=>r.storeId===o.store).length;
    o.issues=issues.filter(i=>i.source===o.store).length;
  }
  return market;
}

// Record one presence per seller, product and UTC day. Keep no historical prices.
export function updatePresence(previous,market,now) {
  const days = (previous ?? []).filter(r=>Date.parse(r.day) >= +now - 14*DAY && r.day < now.toISOString().slice(0,10));
  const entries = market.references.filter(r=>r.collection).map(r=>r.storeId+'/'+r.handle);
  return [...days,{day:now.toISOString().slice(0,10),entries, stores:market.outcomes.filter(o=>o.read>0 && !market.issues.some(i=>i.source===o.store && i.part==='collection_unavailable')).map(o=>o.store)}];
}

const unwanted = /\b(refurbished|replacement|renewed|adapter|cable|spare|accessor(?:y|ies)|refill|subscription|charging|solar panel|mount|filter set|extension|battery pack|kit for|gift card)\b/i;
const smart = /\b(locks?|deadbolts?|thermostats?|hubs?|smart|switchbot air purifier|switchbot k10 pro combo|doorbells?|robot|cameras?|cam|cams?|sensors?|blinds?|curtain|roller shade|bulb|plug|switchbot bot)\b/i;
const word = s=>s.toLowerCase().replace(/[^\da-z]+/g,' ').trim();
export function marketReport(state,config,now) {
  const market=state.market;
  const spikes=(state.discoveries??[]).filter(s=>s.kind==='search-spike' && s.market==='US' &&
    timestamp(s.sourceDate)<=+now && +now-timestamp(s.sourceDate)<=DAY && +now-timestamp(s.observedAt)<=DAY);
  const rows=(market?.references??[]).filter(r=>active(r,now)).map(r=>{
    const candidate=market.plans[r.storeId] ?? null;
    const plan=candidate?.validUntil && !(timestamp(candidate.validUntil)>+now) ? null : candidate;
    const days=(state.marketPresence??[]).filter(o=>o.stores.includes(r.storeId));
    const appearances=days.filter(o=>o.entries.includes(r.storeId+'/'+r.handle)).length;
    const title=word(r.handle);
    const search=spikes.some(d=>title.length>=8 && (' '+word(d.title)+' ').includes(' '+title+' '));
    const scenario=plan ? Math.round(r.price*plan.pct)/100 : null;
    const hold=!r.available ? 'out' : !smart.test(r.name+' '+title) || unwanted.test(r.name+' '+title) ? 'other'
      : !(r.collection || search) ? 'no_signal' : !plan ? 'no_terms' : scenario<config.minCommissionUSD ? 'small' : null;
    // A tracked candidate is not an existing editorial page.
    const catalogReference = state.catalogIdentities && !Object.hasOwn(state.catalogIdentities,r.catalogReference)
      ? null : r.catalogReference;
    return {...r,catalogReference,plan,scenario,search,appearances,sampledDays:days.length,hold};
  });
  // A seller collection is a binary signal, never an order count, market share or proven rank.
  // Separate base-rate scenarios from upper bounds. Favor reviewed models if evidence ties.
  const prospects = rows.filter(r=>!r.hold && (!market.checked || r.directCheck)).sort((a,b)=>Number(b.search)-Number(a.search)
    || Number(a.plan.kind==='ceiling')-Number(b.plan.kind==='ceiling')
    || Number(!!b.catalogReference)-Number(!!a.catalogReference)
    || b.appearances/Math.max(1,b.sampledDays)-a.appearances/Math.max(1,a.sampledDays)
    || b.scenario-a.scenario || a.sku.localeCompare(b.sku));
  const shortlist=[];
  for (const id of new Set(prospects.map(r=>r.storeId))) {
    const options=prospects.filter(r=>r.storeId===id);
    const existing=options.find(r=>r.catalogReference);
    if (existing) shortlist.push(existing);
    shortlist.push(...options.filter(r=>!r.catalogReference).slice(0,existing?1:2));
  }
  return {rows,shortlist,observedAt:market?.observedAt??null,issues:market?.issues??[],outcomes:market?.outcomes??[]};
}

// A private reference may cross into the approved offer pipeline only with a
// matching, separately attested variant, licensed feed and reviewed destination.
// Never take the public rate on a recruitment page as FlowHome's contractual rate.
export function licensedStoreOffers(market, config, now) {
  const offers=[];
  for (const source of config.commercialSources.filter(s=>s.kind==='storefront-us')) {
    if (!source.rightsEvidence || !(timestamp(source.validUntil)>+now) || !source.scopes.includes('offers')) continue;
    for (const p of config.approvedProducts) {
      const item=p.stores?.[source.store];
      if (!item || item.sourceId!==source.id || !identifier(item.handle) || !validId(item.variantId)) continue;
      const r=market.references.find(x=>x.storeId===source.storeId && x.sku===item.sku && x.variantId===item.variantId && x.handle===item.handle);
      if (!r?.directCheck || !active(r,now) || (r.catalogReference && r.catalogReference!==p.slug)) continue;
      const envelope={schemaVersion:1,sourceId:source.id,offers:[{market:'US',store:source.store,sku:r.sku,brand:p.brand,model:p.model,
        sourceUrl:r.url,url:item.url,currency:'USD',price:r.price,availability:r.available?'in-stock':'out-of-stock',
        observedAt:r.observedAt,validUntil:r.validUntil,commissionRate:item.commissionRate,commissionSource:item.commissionSource,
        commissionValidUntil:item.commissionValidUntil}]};
      offers.push(...ingestEnvelope(envelope,config,now).offers.map(o=>({...o,storefront:true,variantId:r.variantId,handle:r.handle,storeId:r.storeId})));
    }
  }
  return offers;
}

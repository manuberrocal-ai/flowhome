import { getDealStatus } from '../../src/lib/deal-state.ts';
import { getCommerceData } from '../../src/lib/commerce-data.ts';
import { approvedDestination, isSearchOnly } from '../../src/lib/amazon-options.ts';
import { linkHealth, validateCommercialLink } from '../maintenance/link-check.mjs';
import { ASIN_PATTERN, amazonConfiguration, createAmazonClient } from './amazon-creators.mjs';

const DAY = 86400000;
const unique = (rows, field, value) => rows.filter(row=>row[field]===value).length===1;
const validLink = p => typeof p.asin==='string' && ASIN_PATTERN.test(p.asin)
  && !validateCommercialLink(p.affiliateUrl).length
  && new URL(p.affiliateUrl).pathname.replace(/\/$/,'')==='/dp/'+p.asin;
const validProduct = (p, catalog) => validLink(p) && typeof p.slug==='string' && /^[a-z0-9-]+$/.test(p.slug)
  && unique(catalog,'asin',p.asin) && unique(catalog,'slug',p.slug);

export function lookupIds(catalog) {
  return catalog.filter(p=>p.catalogActive!==false && validProduct(p,catalog)).map(p=>p.asin).sort();
}

export function lookupAccess(env) {
  const config=amazonConfiguration(env);
  if (config.status!=='configured') return config.status;
  if (config.config.partnerTag!=='flowhomedev-20' || env.AMAZON_CREATORS_VERSION!=='3.1') return 'invalid_configuration';
  return env.AMAZON_DISCOVERY_APPROVED==='true' && env.AMAZON_CATALOG_CHECK_ENABLED==='true' ? 'ready' : 'disabled';
}

// Keep only our own identity check, never the provider payload or a stock inference.
export async function checkIdentities(ids,env,now,clientFactory=createAmazonClient) {
  const access=lookupAccess(env);
  const audit={status:access, batches:0, checkedAt:null, results:{}};
  if (access!=='ready' || !ids.length) return audit;
  const client=clientFactory(amazonConfiguration(env).config);
  audit.checkedAt=now.toISOString();
  audit.status='complete';
  for (let i=0;i<ids.length;i+=10) {
    const batch=ids.slice(i,i+10);
    audit.batches++;
    try {
      const {items,partialErrors}=await client.getItems(batch);
      if (!Array.isArray(items) || items.some(r=>!batch.includes(r?.asin))) throw Error('unexpected_response');
      if (partialErrors) audit.status='partial';
      for (const id of batch) {
        const count=items.filter(r=>r.asin===id).length;
        audit.results[id]=count===1?'returned':count?'ambiguous':'missing';
        if (count!==1) audit.status='partial';
      }
    } catch (error) {
      audit.status='partial';
      for (const id of batch) audit.results[id]='unavailable';
      if ([401,403,429].includes(error?.status)) break;
    }
  }
  return audit;
}

export function reviewDeals(deals,catalog,now) {
  return deals.map(deal=>{
    const window=getDealStatus({start:deal.startDate,end:deal.endDate},now);
    const p=catalog.find(row=>row.slug===deal.productSlug);
    const linkValid=!!p && validProduct(p,catalog) && validLink(deal) && p.asin===deal.asin &&
      p.affiliateUrl===deal.affiliateUrl && unique(deals,'slug',deal.slug) && !!deal.slug;
    // Even a current editorial date range cannot generate a public offer.
    const state=deal.archived===true?'archived':!linkValid || !window.startIso || p.catalogActive===false?'invalid':
      window.status==='active'?'needs_evidence':window.status;
    return {slug:deal.slug,productSlug:deal.productSlug,linkValid,state,window:window.status,
      start:window.startIso,end:window.endIso};
  });
}

export function summarizeDeals(rows,views,now) {
  const active=views.filter(v=>v.promotion===true && Date.parse(v.observedAt)<=+now && +now<Date.parse(v.validUntil));
  return {generatedAt:now.toISOString(),active:active.length,
    expiring:active.filter(v=>Date.parse(v.validUntil)-now<=3*DAY).map(({slug,validUntil})=>({slug,validUntil})),
    archived:rows.filter(d=>d.state==='archived').length, expired:rows.filter(d=>d.window==='expired').length,
    review:rows.filter(d=>!d.linkValid || ['invalid','unknown','needs_evidence'].includes(d.state)).length, records:rows};
}

export function catalogCare({catalog,deals,views,market,sources,changes,lookup,now}) {
  let next=Infinity;
  function boundary(value) {
    const at=Date.parse(value);
    if (at>+now) next=Math.min(next,at);
  }
  const verifiedAt=Date.parse(lookup?.checkedAt);
  const usable=verifiedAt<=+now && +now<verifiedAt+DAY;
  if (usable) boundary(new Date(verifiedAt+DAY).toISOString());
  for (const view of views) boundary(view.validUntil);
  const rows=reviewDeals(deals,catalog,now);
  for (const d of rows) if (d.state!=='archived') { boundary(d.start); boundary(d.end); }
  const promotions=summarizeDeals(rows,views,now);
  const bySlug=new Map(views.map(v=>[v.slug,v]));
  const catalogReview=catalog.map(p=>{
    const search=isSearchOnly(p) && p.affiliateUrl===approvedDestination(p) &&
      unique(catalog,'asin',p.asin) && unique(catalog,'slug',p.slug);
    const linkValid=search || validProduct(p,catalog);
    const health=linkHealth(p,now);
    const observed=getCommerceData(p,now);
    const held=(p.price!=null && !observed.isPriceFresh) || ((p.ownerRating!=null || p.ownerRatingCount!=null) && !observed.isRatingFresh)
      || (p.availabilityStatus!=null && !observed.isAvailabilityFresh) || ((p.originalPrice!=null || p.discountPct!=null) && !observed.showPromotion);
    for (const at of [observed.priceExpiresAt,observed.ratingExpiresAt,observed.availabilityExpiresAt]) boundary(at);
    const matches=market.rows.filter(r=>r.catalogReference===p.slug && r.directCheck===true && r.market==='US' && r.currency==='USD'
      && r.store?.toLowerCase()===p.brand?.toLowerCase() && Number.isFinite(r.price) && r.price>0 && typeof r.available==='boolean'
      && Date.parse(r.observedAt)<=+now && +now<Date.parse(r.validUntil) && Date.parse(r.validUntil)-Date.parse(r.observedAt)<=DAY);
    const store=matches.length===1 && linkValid && p.catalogActive!==false ? matches[0] : null;
    const change=store && changes?.[store.storeId]?.changes.find(c=>c.variantId===store.variantId);
    if (store) boundary(store.validUntil);
    const references=(sources?.rows??[]).filter(r=>linkValid && r.slug===p.slug && p.catalogActive!==false);
    for (const r of references) boundary(r.validUntil);
    const note=sources?.reviews?.[p.slug]??null;
    const monitor=sources?.checks?.find(r=>linkValid && r.slug===p.slug)??null;
    if(monitor) boundary(monitor.validUntil);
    const failedSources=(sources?.issues??[]).filter(i=>i.slug===p.slug).map(i=>i.source);
    const view=!search && bySlug.get(p.slug);
    return {slug:p.slug,asin:p.asin,brand:p.brand,model:p.model??p.name,linkValid,lastPriceCheck:p.priceLastChecked??null,
      lastRatingCheck:p.ratingLastChecked??null,metadata:health.status,held,ambiguousStore:matches.length>1,references,note,monitor,failedSources,
      variant:p.slug==='arlo-essential-outdoor-camera'?'conflicting_pack':p.slug==='tp-link-kasa-smart-plug-mini'?'check_EP10P2_two_pack':'confirm_seller_package',
      currentRetailerOffer:!!view,amazonAvailability:'not_checked',
      amazonIdentity:!linkValid?'blocked':search?'seller_selection':usable?lookup.results[p.asin]??'not_checked':'not_checked',
      // A different channel and package. Never use the brand's observations on the Amazon CTA.
      manufacturer:store ? {store:store.store,sku:store.sku,variant:store.variant,market:'US',url:store.url,change:change?.kind??null,observedAt:store.observedAt,
        validUntil:store.validUntil,price:store.price,available:store.available} : null};
  });
  const issues=[];
  for (const p of catalogReview) {
    if (!p.linkValid) issues.push({slug:p.slug,reason:'check_destination_asin_and_tag'});
    if (p.held) issues.push({slug:p.slug,reason:'unverified_commercial_fields_excluded'});
    if (p.ambiguousStore) issues.push({slug:p.slug,reason:'multiple_store_variants'});
  }
  for (const d of rows) {
    if (!d.linkValid || ['invalid','unknown','needs_evidence'].includes(d.state)) issues.push({slug:d.slug,reason:'check_deal_identity_window_or_evidence'});
  }
  if (usable && lookup.status==='partial') issues.push({source:'amazon',reason:'incomplete_identity_check'});
  const hasUS=p=>!!p.manufacturer || p.references.some(r=>r.market==='US');
  const summary={retired:catalogReview.filter(r=>r.metadata==='retired').length,held:catalogReview.filter(r=>r.held).length,
    usCoverage:catalogReview.filter(hasUS).length,
    usAvailable:catalogReview.filter(p=>p.manufacturer?.available || p.references.some(r=>r.market==='US' && r.available)).length,
    additionalUS:catalogReview.filter(p=>!p.manufacturer && hasUS(p)).length,
    regionalOnly:catalogReview.filter(p=>!hasUS(p) && p.references.length).length,
    priceOnly:catalogReview.filter(p=>!hasUS(p) && !p.references.length && p.monitor?.status==='price_only').length,
    missing:catalogReview.filter(p=>!hasUS(p) && !p.references.length && p.monitor?.status!=='price_only').length,
    leads:catalogReview.filter(p=>p.monitor?.status==='review_candidate').map(p=>p.slug),
    validDestinations:catalogReview.filter(r=>r.linkValid).length,manufacturerChecks:catalogReview.filter(r=>r.manufacturer).length,
    manufacturerInStock:catalogReview.filter(r=>r.manufacturer?.available).length,
    storeChanges:catalogReview.filter(r=>r.manufacturer?.change || r.references.some(ref=>ref.change)).length,
    identityMatches:catalogReview.filter(r=>r.amazonIdentity==='returned').length,
    archived:promotions.archived,expired:promotions.expired,activePromotions:promotions.active,
    nextBoundary:Number.isFinite(next)?new Date(next).toISOString():null};
  return {catalogReview,promotions,summary,issues};
}

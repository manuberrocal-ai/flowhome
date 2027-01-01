import {buildAffiliateUrl} from '../../src/lib/amazon.ts';
import {projectPicks} from './picks.mjs';
import {keyFor} from '../discovery/us-feeds.mjs';

const iso=t=>new Date(t).toISOString();
const age=(s,now,limit)=>Date.parse(s)<=+now && +now-Date.parse(s)<limit;
const day=86400000;
const text=s=>typeof s==='string'&&s.length>=2&&s.length<=96&&/^[\p{L}\p{N} .,'()+&®™_–-]+$/u.test(s);
function verifiedDemand(e,row,now){
  const d=e.demand;
  const floor={'US-search-impressions':100,'US-search-clicks':3,'product-views':30,'qualified-clicks':3,'product-orders':1};
  if(Object.hasOwn(floor,d?.metric)&&Number.isFinite(d.value)&&d.value>=floor[d.metric]&&age(d.periodEnd,now,14*day)){
    return Date.parse(d.periodEnd)+14*day;
  }
  if(row.search?.clicks>=3 || row.search?.impressions>=100)return Date.parse(row.expiresAt);
  return 0;
}
// The checkout may contain approved offer profiles without static detail pages.
// Only an exact seller link and a matching settlement/offer may unlock such a card.
export function onlineBatch({scout,report,products,now}){
  if(scout?.asOf!==report?.generatedAt||!age(scout?.asOf,now,day)||scout.from!==scout.asOf)throw Error('stale_cycle');
  const rows=[],seen=new Set(),asins=new Set();
  const pool=[...scout.ranked,...scout.admissions].filter(x=>['proven','measured','trial'].includes(x.stage));
  const order=['proven','measured','trial'];
  pool.sort((a,b)=>order.indexOf(a.stage)-order.indexOf(b.stage)||(b.dailyNetUSD??0)-(a.dailyNetUSD??0)||
    (b.yieldPer100??0)-(a.yieldPer100??0)||(b.score??0)-(a.score??0)||(b.grossUSD??0)-(a.grossUSD??0));
  for(const row of pool){
    if(rows.length===3)break;
    const slug=row.slug;
    if(seen.has(slug)||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))continue;
    const existing=products.filter(p=>p.slug===slug);
    const p=existing[0];
    if(existing.length>1||p&&(!p.catalogActive||!p.asin||!buildAffiliateUrl(p.asin)||p.affiliateUrl!==buildAffiliateUrl(p.asin)))continue;
    let until=Math.min(Date.parse(row.expiresAt),Date.parse(scout.asOf)+day);
    let addition;
    if(row.stage==='measured'){
      const o=row.observation;
      if(!p||!(o?.clicks>=30&&o.orders>=1&&o.netUSD/o.orders>=1&&o.per100>=1))continue;
      until=Math.min(until,o.until);
    }else{
      const offers=report.evaluations.filter(e=>e.slug===slug);
      const e=offers[0],v=e?.view;
      if(offers.length!==1||!v||v.slug!==slug||v.role!=='primary'||v.currency!=='USD'||!age(v.observedAt,now,day)||
        !Number.isFinite(e.grossCommissionUSD)||e.grossCommissionUSD<1||!(v.price>0)||e.assumptions?.length||
        e.reasons?.some(r=>['insufficient_expected_net','insufficient_observed_net','performance_not_current'].includes(r)))continue;
      const asin=e.affiliateAsin;
      if(v.store!=='Amazon US'||typeof asin!=='string'||!/^B[A-Z0-9]{9}$/.test(asin)||!buildAffiliateUrl(asin)||asins.has(asin))continue;
      if(p&&(p.asin!==asin||keyFor(p.brand,p.model||p.name)!==keyFor(v.brand,v.model)))continue;
      until=Math.min(until,Date.parse(e.commissionValidUntil),Date.parse(v.validUntil),Date.parse(v.observedAt)+day);
      if(row.stage==='trial'){
        if(e.state!=='listed'||e.performance?.clicks>=30)continue;
        until=Math.min(until,verifiedDemand(e,row,now));
      }else{
        if(e.state!=='featured'||!(e.performance?.clicks>=30&&e.retainedOrdersPerDay>0&&e.dailyNetUSD>0&&e.observedNetPer100ClicksUSD>=1))continue;
        until=Math.min(until,Date.parse(e.performance.periodEnd)+14*day);
      }
      if(!p){
        if(products.some(x=>x.asin===asin)||!text(v.brand)||!text(v.model)||
          keyFor(row.brand,row.model)!==keyFor(v.brand,v.model))continue;
        addition={asin,brand:v.brand,model:v.model};
      }
    }
    if(!(until>+now))continue;
    seen.add(slug);asins.add(p?.asin??addition.asin);
    rows.push({slug,expiresAt:iso(until),...(addition?{addition}:{})});
  }
  return publicFile({version:1,asOf:scout.asOf,items:rows},now);
}
export function publicFile(input,now){
  const data=projectPicks(input,now);
  for(const item of data.items){
    const a=input.items.find(x=>x.slug===item.slug)?.addition;
    if(a){
      if(!text(a.brand)||!text(a.model)||!/^B[A-Z0-9]{9}$/.test(a.asin)||!buildAffiliateUrl(a.asin))throw Error('invalid_listing');
      item.addition={asin:a.asin,brand:a.brand,model:a.model};
    }
  }
  return data;
}

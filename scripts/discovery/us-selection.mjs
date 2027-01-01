import {scoreSignals} from '../lib/daily-scoring.mjs';
import {mergeCandidates,keyFor} from './us-feeds.mjs';

// Independent of the approval gate for advertised prices and the existing validated profit engine.
export const weights=Object.freeze({demand:30,commission:25,growth:20,seo:15,quality:10});
const day=86400000;
const stamp=s=>typeof s==='string'?Date.parse(s):NaN;
const recent=(s,now,days)=>stamp(s)<=+now && +now-stamp(s)<days*day;
const positive=x=>Number.isFinite(x)&&x>0;
const count=n=>Number.isSafeInteger(n)&&n>=0;
const id=s=>typeof s==='string'&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s);
const slugPath=s=>'/product/'+s+'/';
const words=s=>' '+String(s).toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()+' ';
const scaled=(v,max)=>Math.min(1,Math.log1p(v)/Math.log1p(max));
const round=x=>Math.round(x*100)/100;
const periodLength=p=>stamp(p?.through)-stamp(p?.from);
function forWindow(row,now){
  return row?.country==='USA' && row.site==='https://flowhome.dev/' && row.type==='web' &&
    periodLength(row)>=0 && periodLength(row)<93*day && recent(row.through,now,15) &&
    stamp(row.through)+day<=+now && Array.isArray(row.pages);
}
function searchFor(context,slug,now){
  const get=p=>{
    if(!p)return;
    const x=p.pages.filter(e=>e.path===slugPath(slug));
    if(x.length!==1)return;
    const r=x[0];
    if(count(r.impressions)&&count(r.clicks)&&r.clicks<=r.impressions&&positive(r.position))return r;
  };
  const p=context?.current,prev=context?.previous;
  if(!forWindow(p,now))return {};
  const current=get(p);
  let before;
  if(current&&prev?.country==='USA'&&prev.type==='web'&&prev.site===p.site&&Array.isArray(prev.pages)&&
     periodLength(prev)===periodLength(p)&&stamp(prev.through)+day===stamp(p.from)) before=get(prev);
  return {current,before,until:stamp(p.through)+15*day};
}
function searchSignal(row){
  if(!row)return null;
  return scaled(row.impressions+5*row.clicks,300);
}
function trendFor(trends,row){
  // Pair a manufacturer token and a specific model. E.g. “C120” alone cannot distinguish two cameras.
  const brand=words(row.brand).trim(),model=words(row.model).trim();
  if(brand.length<3||model.length<3||!/\d/.test(model))return false;
  return trends.some(t=> t.includes(' '+model+' ')&&t.includes(' '+brand+' '));
}
function listingInfo(product,review,now){
  const exact=review?.slug===product.slug && review.asin===product.asin && review.linkValid===true &&
    review.held===false && review.ambiguousStore===false;
  const refs=(exact?review.references:[])?.filter(r=>r.slug===product.slug&&r.market==='US'&&
    typeof r.available==='boolean'&&positive(r.price)&&recent(r.observedAt,now,1)&&stamp(r.validUntil)>+now)??[];
  const latest=new Map();
  for(const r of refs){
    const prev=latest.get(r.store);
    if(!prev||stamp(prev.observedAt)<stamp(r.observedAt)||(prev.observedAt===r.observedAt&&!r.available))latest.set(r.store,r);
  }
  const available=[...latest.values()].filter(r=>r.available);
  return {exact,knownOut:latest.size>0&&!available.length,reference:available.length>0,
    expires:available.length?Math.max(...available.map(r=>Math.min(stamp(r.validUntil),stamp(r.observedAt)+day))):Infinity};
}
function incomeFor(income,p,now){
  const period=income?.period;
  if(period?.eligible!==true||period.amazonTag!=='flowhomedev-20'||period.amazonDayClosed!==true||
     !recent(income.asOf,now,2)||!recent(period.before,now,3)||stamp(period.before)>stamp(income.asOf)||
     !Array.isArray(income.products))return null;
  const rows=income.products.filter(x=>x.slug===p.slug&&x.network==='Amazon');
  if(rows.length!==1)return null;
  const r=rows[0];
  if(!count(r.orders)||!Number.isFinite(r.netUSD)||!count(r.clicks)||!r.clicks||income.clickDetail!==true)return null;
  return {clicks:r.clicks,orders:r.orders,netUSD:r.netUSD,per100:round(100*r.netUSD/r.clicks),until:Math.min(stamp(income.asOf)+2*day,stamp(period.before)+3*day)};
}
function features(s){
  return scoreSignals(Object.fromEntries(Object.entries(s).filter(([,v])=>v!==null).map(([k,[value,evidence]])=>[k,{value,evidence}])),weights);
}
const byScore=(a,b)=>(b.score??-1)-(a.score??-1)||a.key.localeCompare(b.key);
const validIdentifier=p=>p.catalogActive===true && id(p.slug)&&/^[A-Z0-9]{10}$/.test(p.asin);
export function selectUS({now,products,report={},discoveries=[],extra=[],search,income,config}){
  const asOf=now.toISOString();
  const fresh=recent(report.generatedAt,now,1);
  const reviews=fresh?report.catalogReview||[]:[];
  const evaluations=fresh?report.evaluations||[]:[];
  const active=products.filter(validIdentifier);
  const limit=Math.max(1,config.minCommissionUSD), minClicks=Math.max(30,config.minObservedClicks);
  const signals=discoveries.filter(x=>x.sourceId==='google-trends-us'&&x.market==='US'&&x.kind==='search-spike'&&recent(x.sourceDate,now,1)&&recent(x.observedAt,now,1));
  const trends=signals.map(x=>words(x.title));
  const fromBase=fresh?(report.research??[]).filter(x=>x.source==='energy-star-thermostats')
    .map(x=>({source:'thermostats',brand:x.brand,model:x.model,region:'USA',category:'smart-thermostat'})):[];
  const research=mergeCandidates([...extra,...fromBase],products).map(row=>{
    const spike=trendFor(trends,row);
    return {...row,stage:row.ambiguous?'identity_conflict':'check_retail_identity',spike,
      ...features({demand:spike?[0.2,'trends-us']:null,quality:row.ambiguous?null:[row.region==='USA'?0.4:0.2,'directory']})};
  }).sort((a,b)=>((b.score??-1)-(a.score??-1))||b.sources.length-a.sources.length||String(b.date??'').localeCompare(String(a.date??''))||byScore(a,b));
  // Approved US offers can have a commercial profile before an editorial page exists.
  // Only the existing licensed offers pipeline can publish them, never a directory.
  const admissions=evaluations.flatMap(e=>{
    const v=e.view;
    if(!id(e.slug)||!v||v.slug!==e.slug||products.some(p=>p.slug===e.slug||
       keyFor(p.brand,p.model||p.name)===keyFor(v.brand,v.model))||
       evaluations.filter(x=>x.slug===e.slug).length!==1||v.role!=='primary'||
       !['featured','listed'].includes(e.state)||v.currency!=='USD'||!positive(v.price)||
       !recent(v.observedAt,now,1)||!(stamp(v.validUntil)>+now)||!(e.grossCommissionUSD>=limit)||
       !Number.isFinite(e.grossCommissionUSD)||e.assumptions?.length||
       e.reasons?.some(r=>['insufficient_expected_net','insufficient_observed_net','performance_not_current'].includes(r)))return [];
    const verified=e.state==='featured'&&e.performance?.clicks>=minClicks&&positive(e.dailyNetUSD)&&
      positive(e.retainedOrdersPerDay)&&positive(e.observedNetPer100ClicksUSD);
    const interest=recent(e.demand?.periodEnd,now,14)&&positive(e.demand?.value)&&
      ['US-search-clicks','US-search-impressions','product-views','qualified-clicks','product-orders'].includes(e.demand.metric);
    if(!verified&&((e.performance?.clicks??0)>=minClicks||(!interest&&!trendFor(trends,v))))return [];
    return [{slug:e.slug,brand:v.brand,model:v.model,stage:verified?'proven':'trial',
      grossUSD:e.grossCommissionUSD,expiresAt:new Date(Math.min(stamp(v.validUntil),stamp(v.observedAt)+day,stamp(report.generatedAt)+day)).toISOString()}];
  }).sort((a,b)=>Number(b.stage==='proven')-Number(a.stage==='proven')||b.grossUSD-a.grossUSD);
  const ranked=[];
  for(const p of active){
    const key=keyFor(p.brand,p.model||p.name);
    const matching=reviews.filter(r=>r.slug===p.slug);
    const check=matching.length===1?matching[0]:null;
    const entry=listingInfo(p,check,now);
    const matches=evaluations.filter(e=>e.slug===p.slug);
    const e=matches.length===1?matches[0]:null;
    const v=e?.view;
    const known=v && v.slug===p.slug && keyFor(v.brand,v.model)===key && v.currency==='USD'&&v.role==='primary'&&['listed','featured'].includes(e.state) &&
      positive(v.price)&&recent(v.observedAt,now,1)&&stamp(v.validUntil)>+now;
    const gross=known&&Number.isFinite(e.grossCommissionUSD)?e.grossCommissionUSD:null;
    const observation=known?null:incomeFor(income,p,now);
    const searchRow=searchFor(search,p.slug,now);
    const g=searchRow.current;
    const spike=trendFor(trends,p);
    const d=known && recent(e.demand?.periodEnd,now,14)&&positive(e.demand.value)&&
      ['US-search-clicks','US-search-impressions','product-views','qualified-clicks','product-orders'].includes(e.demand.metric)?e.demand:null;
    const growth=g&&searchRow.before?.impressions>0?(g.impressions-searchRow.before.impressions)/searchRow.before.impressions:
      d&&Number.isFinite(e.growth)?e.growth:null;
    const evidence=features({
      demand:d?[scaled(d.value,300),'validated-product-metric']:g?[searchSignal(g),'gsc-us-page']:spike?[0.2,'trends-us']:null,
      commission:gross===null?null:[Math.min(1,Math.max(0,gross)/10),'approved-commission'],
      growth:growth===null?null:[Math.min(1,Math.max(0,growth)),'matched-periods'],
      seo:g?.impressions?[Math.min(1,g.impressions/40)*(g.position>=4&&g.position<=20?1:0.3)*(1-g.clicks/g.impressions),'gsc-us-opportunity']:null,
      quality:known?[1,'approved-in-stock']:entry.reference?[0.7,'private-us-reference']:null
    });
    const reasons=[];
    let stage='monitor',yieldPer100=null;
    const badHistory=observation && (observation.netUSD<0 || (observation.clicks>=minClicks &&
      (!observation.orders||observation.per100<config.minExpectedNetPer100ClicksUSD||observation.netUSD/observation.orders<limit)));
    if(active.filter(x=>x.slug===p.slug||x.asin===p.asin).length!==1||!entry.exact||matches.length>1||e&&!known){
      reasons.push('identity_or_offer');
    }else if(entry.knownOut&&!known){
      reasons.push('out_of_stock');
    }else if(gross!==null&&gross<limit){
      reasons.push('below_commission_floor');
    }else if(badHistory||e?.reasons?.some(r=>['insufficient_expected_net','insufficient_observed_net'].includes(r))){
      reasons.push('weak_return');
    }else if(known&&e.state==='featured'&&e.performance?.clicks>=minClicks&&gross>=limit&&
        e.retainedOrdersPerDay>0&&positive(e.observedNetPer100ClicksUSD)&&positive(e.dailyNetUSD)&&!e.assumptions?.length){
      stage='proven';yieldPer100=e.observedNetPer100ClicksUSD;
    }else if(!known&&entry.reference&&observation?.clicks>=minClicks&&observation.orders>0&&
      observation.per100>=config.minExpectedNetPer100ClicksUSD&&observation.netUSD/observation.orders>=limit){
      stage='measured';yieldPer100=observation.per100;
    }else if(known&&e.state==='listed'&&gross>=limit&&(d||g?.impressions||spike)&&!e.reasons?.includes('performance_not_current')&&
       (e.performance?.clicks??0)<minClicks&&!e.assumptions?.length){
      stage='trial';
    }else if(!known&&entry.reference&&(g?.impressions||spike)&&(observation?.clicks??0)<minClicks){
      stage='explore';reasons.push('earnings_unverified');
    }else reasons.push('insufficient_evidence');
    const until=Math.min(+now+day,stamp(report.generatedAt)+day,known?Math.min(stamp(v.validUntil),stamp(v.observedAt)+day):entry.expires,
      g?searchRow.until:Infinity,observation?.until??Infinity,
      spike?Math.max(...signals.filter(t=>trendFor([words(t.title)],p)).map(t=>Math.min(stamp(t.sourceDate),stamp(t.observedAt))+day)):Infinity);
    ranked.push({key,slug:p.slug,name:p.name,category:p.category,stage,reasons,...evidence,
      search:g??null,spike,grossUSD:gross,observation,yieldPer100,dailyNetUSD:stage==='proven'?e.dailyNetUSD:null,
      expiresAt:Number.isFinite(until)?new Date(until).toISOString():null});
  }
  // A model can enter a test before its first sale. Never promote an unknown identity
  // or manufacture a public product URL from RSS, a model string or a retailer's URL.
  const priority=['proven','measured','trial','explore','monitor'];
  ranked.sort((a,b)=>priority.indexOf(a.stage)-priority.indexOf(b.stage)||
    (b.dailyNetUSD??0)-(a.dailyNetUSD??0)||(b.yieldPer100??0)-(a.yieldPer100??0)||byScore(a,b));
  const picks=[];
  for(const row of ranked){
    if(row.stage==='monitor'||stamp(row.expiresAt)<=+now||!row.expiresAt)continue;
    if(row.stage==='explore'&&picks.some(x=>x.category===row.category||x.stage==='explore'))continue;
    picks.push(row);
    if(picks.length===3)break;
  }
  const drafts=research.filter(x=>!x.ambiguous&&x.region==='USA').filter((r,i,all)=>
    all.findIndex(x=>x.category===r.category)===i).map(row=>({
      brand:row.brand,model:row.model,category:row.category,sources:row.sources,spike:row.spike,
      stage:'research',needs:['US variant and seller','attributable link','commission','buyer fit and sources']
    }));
  return {version:1,asOf,weights,ranked,research,drafts,admissions,picks,
    public:{version:1,asOf,items:picks.map(r=>({slug:r.slug,expiresAt:r.expiresAt}))}};
}

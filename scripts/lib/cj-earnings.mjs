import {digest} from './commerce-cycle-core.mjs';
const day=86400000;
const isId=s=>typeof s==='string' && /^[1-9]\d{0,19}$/.test(s);
const requireData=ok=>{if(!ok)throw Error('incomplete_cj_reporting');};
const stamp=ms=>new Date(ms).toISOString().replace('.000Z','Z');
const date=ms=>new Date(ms).toISOString().slice(0,10);

// FlowHome GA4 reports in Buenos Aires (UTC-03). Work in complete local
// calendar days. Do not add daily counts of distinct users.
export function reportingPeriod(now,offsetDays=0) {
  const end=Math.floor((+now-3*3600000)/day)*day-offsetDays*day;
  const start=end-28*day;
  return {from:date(start),through:date(end-day),since:stamp(start+10800000),before:stamp(end+10800000)};
}
// A fresh installation must never divide pre-installation commissions by a
// partial population. Keep the full ledger and open a separate shorter window.
export function measuredWindow(period,firstFullDay) {
  if(typeof firstFullDay!=='string'||!/^20\d\d-\d\d-\d\d$/.test(firstFullDay)||firstFullDay>period.through)return null;
  const ms=Date.parse(firstFullDay+'T00:00:00Z');
  if(!Number.isFinite(ms)||date(ms)!==firstFullDay)return null;
  return firstFullDay<=period.from?period:{...period,from:firstFullDay,since:stamp(ms+10800000)};
}
export async function readSales(client,period) {
  const seen=new Map(),pages=new Set();
  let cursor;
  requireData(Date.parse(period.before)>Date.parse(period.since) && Date.parse(period.before)-Date.parse(period.since)<=31*day);
  for(let n=0;n<20;n++) {
    const batch=await client('sales',period.since,period.before,...(cursor?[cursor]:[]));
    const page=batch?.publisherCommissions;
    requireData(Array.isArray(page?.records)&&page.records.length===page.count && page.count<=10000);
    for(const r of page.records) {
      requireData(isId(r?.commissionId)&&Date.parse(r.postingDate)>=Date.parse(period.since)&&
        Date.parse(r.postingDate)<Date.parse(period.before));
      const prev=seen.get(r.commissionId);
      if(prev)requireData(digest(prev)===digest(r));
      else seen.set(r.commissionId,r);
    }
    if(page.payloadComplete===true)return [...seen.values()];
    cursor=page.maxCommissionId;
    requireData(page.payloadComplete===false&&page.count>0&&isId(cursor)&&!pages.has(cursor));
    pages.add(cursor);
  }
  throw Error('too_many_cj_pages');
}
const dollars=units=>Number(units)/1e6;
function amount(value) {
  const raw=String(value);
  requireData(/^-?(0|[1-9]\d{0,8})(\.\d{1,6}0*)?$/.test(raw));
  const [whole,frac='']=raw.replace('-','').split('.');
  return BigInt(whole+frac.slice(0,6).padEnd(6,'0'))*(raw.startsWith('-')?-1n:1n);
}

// Count movements by posting date, including prior-period credits and reversals.
// The landing link describes the referral only. The purchased SKU may differ.
export function reconcile(records,cj,tracked) {
  const groups=new Map(),byId=new Map();
  let otherSites=0,unassigned=0,otherActions=0,corrections=0,verifiedLinks=0,differentProduct=0,unknownSKU=0;
  let adjustments=0n;
  for(const r of records) {
    requireData(r?.publisherId===cj.publisherCompanyId && r.advertiserId==='5661292' && isId(r.commissionId));
    if(byId.has(r.commissionId)){requireData(byId.get(r.commissionId)===digest(r));continue;}
    byId.set(r.commissionId,digest(r));
    if(!['item_sale','sim_sale'].includes(r.actionType?.toLowerCase())) {
      requireData(['bonus','click','imp','item_lead','perf_inc','sim_lead'].includes(r.actionType?.toLowerCase()));
      otherActions++;
      continue;
    }
    if(!isId(r.websiteId)){unassigned++;continue;}
    if(r.websiteId!==cj.websiteId){otherSites++;continue;}
    const state=r.actionStatus?.toLowerCase();
    requireData(['new','extended','locked','closed'].includes(state)&&typeof r.original==='boolean'&&isId(r.originalActionId));
    const delta=amount(r.pubCommissionAmountUsd);
    const group=groups.get(r.originalActionId)??{original:false,balance:0n,pending:false,locked:false};
    if(r.original){
      requireData(!group.original);
      group.original=true;
      const entry=tracked.find(t=>'fh8-'+t.variantId===r.shopperId);
      if(entry&&r.aid==='15037301'){verifiedLinks++;group.linkConfirmed=true;}
      const bought=(r.items??[]).filter(i=>Number(i.quantity)>0).map(i=>i.sku);
      if(!bought.length||bought.some(sku=>!tracked.some(t=>t.sku===sku)))unknownSKU++;
      if(entry&&bought.length&&!bought.includes(entry.sku))differentProduct++;
    } else {corrections++;adjustments+=delta;}
    group.balance+=delta;
    group.pending||=state==='new'||state==='extended';
    group.locked||=state==='locked';
    groups.set(r.originalActionId,group);
  }
  let pending=0n,locked=0n,closed=0n,originals=0,cancelled=0,priorAdjustments=0;
  let positiveFirm=0,positivePending=0,positiveWithLink=0;
  for(const g of groups.values()) {
    if(g.original)originals++;else priorAdjustments++;
    if(g.original&&g.balance===0n)cancelled++;
    if(g.original&&g.balance>0n){
      if(g.pending)positivePending++;
      else{positiveFirm++;if(g.linkConfirmed)positiveWithLink++;}
    }
    if(g.pending)pending+=g.balance;
    else if(g.locked)locked+=g.balance;
    else closed+=g.balance;
  }
  for(const n of [pending,locked,closed,adjustments,locked+closed])requireData(Number.isSafeInteger(Number(n)));
  return {status:'complete',records:byId.size,originals,corrections,cancelled,priorAdjustments,otherSites,unassigned,otherActions,
    verifiedLinks,unmatchedLinks:originals-verifiedLinks,differentProduct,unknownSKU,positiveFirm,positivePending,positiveWithLink,
    pendingUSD:dollars(pending),lockedUSD:dollars(locked),closedUSD:dollars(closed),adjustmentsUSD:dollars(adjustments),
    firmUSD:dollars(locked+closed),paidUSD:null};
}

export function perHundred(sales,users,period) {
  if(sales?.status!=='complete'||sales.unassigned!==0||!Number.isFinite(sales.firmUSD))return null;
  if(users?.host!=='flowhome.dev'||users.source!=='ga4.totalUsers'||users.from!==period.from||
     users.through!==period.through||users.zone!=='America/Argentina/Buenos_Aires'||
     !Number.isSafeInteger(users.count)||users.count<=0||users.complete!==true)return null;
  return Number((sales.firmUSD*100/users.count).toFixed(4));
}

export async function gaUsers(period,env,request=fetch) {
  const id=env.FLOWHOME_GA4_PROPERTY_ID,token=env.FLOWHOME_GA4_ACCESS_TOKEN;
  if(!isId(id)||!token)return null;
  const result=await request('https://analyticsdata.googleapis.com/v1beta/properties/'+id+':runReport',{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:JSON.stringify({metrics:[{name:'totalUsers'}],dateRanges:[{startDate:period.from,endDate:period.through}],
      dimensionFilter:{filter:{fieldName:'hostName',stringFilter:{matchType:'EXACT',value:'flowhome.dev'}}}})});
  requireData(result.ok);
  const data=await result.json(),meta=data?.metadata;
  const value=data?.rows?.[0]?.metricValues?.[0]?.value;
  requireData(['America/Argentina/Buenos_Aires','America/Buenos_Aires'].includes(meta?.timeZone)&&
    !meta.subjectToThresholding&&!meta.dataLossFromOtherRow&&!meta.samplingMetadatas?.length&&
    data.metricHeaders?.length===1&&data.metricHeaders[0].name==='totalUsers'&&
    data.rows?.length===1&&data.rowCount===1&&/^\d+$/.test(value)&&Number.isSafeInteger(Number(value)));
  return {source:'ga4.totalUsers',zone:'America/Argentina/Buenos_Aires',host:'flowhome.dev',from:period.from,through:period.through,
    count:Number(value),complete:true};
}

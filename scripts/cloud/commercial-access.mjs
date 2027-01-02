// Private diagnostics. No item, contract, price, tracking URL or payout leaves the runner.
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {cjReader} from './measure.mjs';
import {activeTerms,readPrices} from '../lib/cj-live.mjs';
import {readSales,reconcile,reportingPeriod} from '../lib/cj-earnings.mjs';
import {amazonConfiguration,createAmazonClient} from '../lib/amazon-creators.mjs';
import {readProducts} from '../lib/content-utils.mjs';
import {buildAffiliateUrl} from '../../src/lib/amazon.ts';
import {impactCatalog} from './impact-catalog.mjs';

const day=86400000;
const assert=x=>{if(!x)throw Error('commercial_source_invalid');};
const known=(s,now)=>Date.parse(s)<=+now&&Date.parse(s)>+now-day;
const validRate=n=>Number.isInteger(n)&&n>0&&n<=10000;
const future=(s,now)=>Date.parse(s)>+now;
const iso=n=>new Date(n).toISOString();
const usd=x=>['string','number'].includes(typeof x)&&/^(0|[1-9]\d{0,5})(\.\d{1,2}0*)?$/.test(String(x))&&Number(x)>0;
const fresh=(r,now)=>known(r.observedAt,now)&&future(r.expires,now)&&Date.parse(r.expires)<=Date.parse(r.observedAt)+day;

// A private shortlist, never a claim of realized profit. Compare verified net
// earnings per 100 outbound clicks separately from trials priced per sale.
export function shortlist(rows,now,performance=[]){
  const list=[],counts=new Map();
  const key=r=>JSON.stringify([r.source,r.account,r.product]);
  for(const r of rows)counts.set(key(r),(counts.get(key(r))??0)+1);
  for(const r of rows){
    if(!['cj','impact','amazon'].includes(r.source)||!r.account||!r.product||counts.get(key(r))!==1||
      !fresh(r,now)||!validRate(r.bps)||!usd(r.price)||r.stock!=='IN_STOCK'||r.market!=='US'||r.currency!=='USD')continue;
    const cents=Math.floor(Math.round(Number(r.price)*100)*r.bps/10000);
    if(cents<100)continue;
    const matches=performance.filter(p=>key(p)===key(r));
    if(matches.length>1)continue;
    const p=matches[0];
    let netPer100=null;
    if(p){
      if(p.reconciled!==true||p.currency!=='USD'||p.market!=='US'||Date.parse(p.through)>+now||
        !(Date.parse(p.through)>+now-14*day)||!Number.isSafeInteger(p.clicks)||p.clicks<0||
        !Number.isSafeInteger(p.orders)||p.orders<0||!Number.isSafeInteger(p.netCents))continue;
      if(p.clicks>=30){
        if(p.orders<1||p.netCents/p.orders<100||p.netCents/p.clicks<1)continue;
        netPer100=p.netCents/p.clicks;
      }
    }
    list.push({...r,estimatedUSD:cents/100,netPer100});
  }
  return list.sort((a,b)=>(b.netPer100??0)-(a.netPer100??0)||b.estimatedUSD-a.estimatedUSD||key(a).localeCompare(key(b)));
}

export async function checkCJ(client,config,tracked,now){
  const terms=await activeTerms(client,tracked,{},now);
  const data=await readPrices(client,config,tracked,now);
  const rows=data.rows.map(r=>{
    const t=terms.variants.find(t=>t.variantId===r.variantId&&t.sku===r.sku);
    assert(t&&known(terms.observedAt,now));
    return {source:'cj',account:terms.program,product:t.slug,market:terms.market,currency:terms.currency,stock:r.stock,
      price:r.price,bps:t.bps,observedAt:r.observedAt,expires:iso(Math.min(Date.parse(terms.validUntil),Date.parse(r.validUntil)))};
  });
  const period=reportingPeriod(now);
  let settlement=null;
  try{
    const sales=reconcile(await readSales(client,period),config,tracked);
    if(sales.unassigned===0)settlement={period,firmUSD:sales.firmUSD,pendingUSD:sales.pendingUSD,orders:sales.originals};
  }catch{/* Unknown is different from zero. */}
  return {rows,total:data.total,current:data.current,latest:data.latest,settlement};
}

export async function checkAmazon(client,products,now,terms=[]){
  const rows=[],wanted=products.filter(p=>p.catalogActive&&typeof p.asin==='string'&&/^B[A-Z0-9]{9}$/.test(p.asin)
    &&p.affiliateUrl&&p.affiliateUrl===buildAffiliateUrl(p.asin));
  assert(wanted.length>0&&new Set(wanted.map(p=>p.asin)).size===wanted.length);
  for(let i=0;i<wanted.length;i+=10){
    const ids=wanted.slice(i,i+10).map(p=>p.asin);
    const result=await client.getItems(ids);
    assert(result.partialErrors===0&&Array.isArray(result.items)&&result.items.length===ids.length);
    for(const asin of ids){
      const items=result.items.filter(it=>it.asin===asin);
      assert(items.length===1);
      const winners=items[0].offersV2?.listings?.filter(l=>l.isBuyBoxWinner===true)??[];
      if(winners.length!==1)continue;
      const [w]=winners, money=w.price?.money;
      if(w.condition?.value!=='New'||w.dealDetails!=null||money?.currency!=='USD'||!usd(money.amount)||
        w.availability?.type!=='IN_STOCK'||(w.availability.minOrderQuantity??1)!==1||(w.availability.maxOrderQuantity??1)<1)continue;
      const match=terms.filter(r=>r.asin===asin&&r.market==='US'&&r.tag==='flowhomedev-20'&&r.source==='verified-asins'
        &&r.evidence&&validRate(r.bps)&&Date.parse(r.from)<=+now&&future(r.until,now));
      const term=match.length===1?match[0]:null;
      rows.push({source:'amazon',account:'flowhomedev-20',product:asin,market:'US',currency:'USD',stock:'IN_STOCK',
        price:money.amount,bps:term?.bps??null,observedAt:iso(now),expires:iso(Math.min(+now+day,term?Date.parse(term.until):Infinity))});
    }
  }
  return {total:wanted.length,current:rows.length,rows};
}

// Count additional joined USD feeds so a newly approved store is noticed even
// before its rules are mapped. Never borrow SwitchBot's payout or links.
async function countInventory(config,token,request){
  const query='{shoppingProducts(companyId:"'+config.publisherCompanyId+'",partnerStatus:JOINED,currency:"USD",includeDeletedProducts:false,limit:1,offset:0){count totalCount}}';
  const res=await request('https://ads.api.cj.com/query',{method:'POST',redirect:'error',signal:AbortSignal.timeout(20000),
    headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({query})});
  assert(res.ok);
  const json=await res.json(),products=json.data?.shoppingProducts;
  assert(!json.errors?.length&&Number.isSafeInteger(products?.totalCount)&&products.totalCount>=0&&products.count===Math.min(1,products.totalCount));
  return products.totalCount;
}

const list=s=>{const v=JSON.parse(s||'[]');assert(Array.isArray(v));return v;};
export async function reviewAccess(env,now=new Date(),request=fetch){
  const summary={};
  async function inspect(name,enabled,run){
    if(!enabled){summary[name]={status:'off'};return;}
    try{
      const data=await run(),ranked=shortlist(data.rows,now);
      summary[name]={status:data.current===0?'no_current_data':ranked.length?'priced_trials':'missing_matches_or_terms',
        checked:data.total,fresh:data.current,matched:data.rows.length,trials:ranked.length};
      if(name==='cj'){
        summary[name].reconciled=data.settlement!==null;
        summary[name].additionalUsdRows=data.additionalUsdRows;
      }
    }catch{summary[name]={status:'incomplete'};}
  }
  if(env.FLOWHOME_READ_CJ==='true'&&!env.CJ_REPORT_TOKEN)summary.cj={status:'awaiting_access'};
  else await inspect('cj',env.FLOWHOME_READ_CJ==='true',async()=>{
    const config={publisherCompanyId:env.CJ_COMPANY_ID,websiteId:env.CJ_WEBSITE_ID};
    assert(config.publisherCompanyId!==config.websiteId);
    const registry=JSON.parse(await readFile(new URL('../../data/commerce-market.json',import.meta.url),'utf8'));
    const tracked=registry.stores.find(s=>s.id==='switchbot').tracked;
    const result=await checkCJ(cjReader(config,env.CJ_REPORT_TOKEN,request),config,tracked,now);
    const total=await countInventory(config,env.CJ_REPORT_TOKEN,request);
    assert(total>=result.total);
    return {...result,additionalUsdRows:total-result.total};
  });
  await inspect('amazon',env.FLOWHOME_READ_AMAZON==='true',async()=>{
    const {config}=amazonConfiguration(env);
    assert(config?.partnerTag==='flowhomedev-20'&&env.AMAZON_CREATORS_VERSION==='3.1');
    const api=createAmazonClient(config,{fetchImpl:request});
    return checkAmazon(api,readProducts(fileURLToPath(new URL('../../',import.meta.url))),now,list(env.AMAZON_US_VERIFIED_RULES));
  });
  await inspect('impact',env.FLOWHOME_READ_IMPACT==='true',()=>impactCatalog(env,now,request,list(env.IMPACT_US_VERIFIED_RULES)));
  return summary;
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const result=await reviewAccess(process.env);
  console.log(JSON.stringify(result));
  if(result.cj.status==='awaiting_access')console.warn('::notice::Waiting for CJ access. No CJ request was made.');
  if(result.cj.additionalUsdRows>0)console.warn('::notice::Additional inventory needs a verified partner mapping.');
  if(Object.values(result).some(x=>x.trials>0))console.warn('::notice::Fresh trial candidates available for commercial review.');
  if(Object.values(result).every(x=>x.status==='off')||Object.values(result).some(x=>x.status==='incomplete'||x.reconciled===false))process.exitCode=1;
}

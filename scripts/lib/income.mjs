import {reportingPeriod,measuredWindow,reconcile,perHundred} from './cj-earnings.mjs';
import {switchBotSlug} from '../../src/lib/cj-switchbot-link.ts';

export const start='2026-12-21';
const newStoreFrom='2026-12-28';
const amazonTagFor=period=>period.through<newStoreFrom?'flowhome-20':'flowhomedev-20';
export const property='543571866';
const zone='America/Argentina/Buenos_Aires';
const check=x=>{if(!x)throw Error('invalid_income_evidence');};
const count=n=>Number.isSafeInteger(n)&&n>=0;
const amount=n=>Number.isFinite(n)&&Math.abs(n)<1e8&&Math.round(n*1e6)/1e6===n;
const money=n=>Math.round(n*1e6)/1e6;
export function periodFor(now) {
  const full=reportingPeriod(now);
  // Never reconcile two stores against one GA4 population. Keep historical
  // cuts reproducible and start the new cohort after its first day closes.
  const window=measuredWindow(full,full.through<newStoreFrom?start:newStoreFrom);
  return {...(window??full),amazonTag:amazonTagFor(full),eligible:!!window,days:window?(Date.parse(window.before)-Date.parse(window.since))/86400000:0};
}
function exact(x,period,now) {
  const t=Date.parse(x?.checkedAt);
  check(x?.complete===true&&x.from===period.from&&x.through===period.through&&
    t>=Date.parse(period.before)&&t<=+now&&+now-t<86400000);
}
export function googleObservation(x,period,now) {
  exact(x,period,now);
  check(x.property===property&&x.host==='flowhome.dev'&&x.zone===zone&&x.source==='ga4.totalUsers'&&count(x.count));
  return {from:x.from,through:x.through,complete:true,zone,host:x.host,source:x.source,property,count:x.count,checkedAt:x.checkedAt};
}
export function amazonObservation(x,period,now) {
  exact(x,period,now);
  check(period.through<newStoreFrom||period.from>=newStoreFrom);
  check(x.source==='amazon.products'&&x.market==='US'&&x.tag===amazonTagFor(period)&&x.currency==='USD'&&
    count(x.orders)&&count(x.shipped)&&amount(x.netUSD)&&count(x.clicks)&&x.excludesBonus===true);
  // A zero headline can include fully reversed shipments. Never infer item totals from it.
  let products=null;
  if(Array.isArray(x.products)){
    const seen=new Set();
    products=x.products.map(p=>{
      check(typeof p.asin==='string'&&/^[A-Z0-9]{10}$/.test(p.asin)&&!seen.has(p.asin)&&amount(p.netUSD)&&count(p.shipped));
      seen.add(p.asin);
      return {asin:p.asin,netUSD:p.netUSD,shipped:p.shipped};
    });
    check(products.reduce((n,p)=>n+p.shipped,0)===x.shipped&&
      money(products.reduce((n,p)=>n+p.netUSD,0))===x.netUSD);
  } else check(x.products==null);
  check(x.allClicks==null||count(x.allClicks));
  return {source:x.source,market:x.market,tag:x.tag,currency:x.currency,complete:true,from:x.from,through:x.through,
    checkedAt:x.checkedAt,orders:x.orders,shipped:x.shipped,netUSD:x.netUSD,clicks:x.clicks,products,allClicks:x.allClicks??null,excludesBonus:true};
}

// A listing click identifies a referral, not necessarily what was bought.
// Group all adjustments with the original before allocating any USD.
export function groupCJ(records,cj,tracked){
  const sales=reconcile(records,cj,tracked);
  const actions=new Map(),byProduct=new Map();
  for(const r of records){
    if(r.websiteId!==cj.websiteId||!['item_sale','sim_sale'].includes(r.actionType.toLowerCase()))continue;
    if(!actions.has(r.originalActionId))actions.set(r.originalActionId,[]);
    actions.get(r.originalActionId).push(r);
  }
  for(const rows of actions.values()){
    const order=rows.find(r=>r.original);
    const skus=new Set(rows.flatMap(r=>(r.items??[]).map(i=>i.sku)));
    const match=order?.items?.some(i=>Number(i.quantity)>0)&&skus.size===1?
      tracked.filter(t=>t.sku&&skus.has(t.sku)):[];
    const slug=match.length===1?switchBotSlug(match[0].handle,match[0].variantId):null;
    if(!byProduct.has(slug))byProduct.set(slug,[]);
    for(const r of rows)byProduct.get(slug).push(r);
  }
  const rows=Array.from(byProduct,([slug,items])=>{
    const result=reconcile(items,cj,tracked);
    const firmOrders=new Set();
    for(const item of items)if(item.original){
      const order=reconcile(actions.get(item.originalActionId),cj,tracked);
      if(order.firmUSD>0)firmOrders.add(item.originalActionId);
    }
    return {slug,netUSD:result.firmUSD,pendingUSD:result.pendingUSD,orders:firmOrders.size};
  });
  check(money(rows.reduce((n,r)=>n+r.netUSD,0))===sales.firmUSD);
  return {sales,rows};
}

async function eventCounts(period,env,request,axis,events){
  check(['product_slug','cta_position'].includes(axis));
  const field='customEvent:'+axis;
  if(env.FLOWHOME_GA4_PROPERTY_ID!==property||!env.FLOWHOME_GA4_ACCESS_TOKEN)return null;
  const response=await request('https://analyticsdata.googleapis.com/v1beta/properties/'+property+':runReport',{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),
    headers:{Authorization:'Bearer '+env.FLOWHOME_GA4_ACCESS_TOKEN,'Content-Type':'application/json'},
    body:JSON.stringify({dateRanges:[{startDate:period.from,endDate:period.through}],limit:10000,
      dimensions:[{name:'eventName'},{name:field}],metrics:[{name:'eventCount'}],
      dimensionFilter:{andGroup:{expressions:[{filter:{fieldName:'hostName',stringFilter:{matchType:'EXACT',value:'flowhome.dev',caseSensitive:true}}},
        {filter:{fieldName:'eventName',inListFilter:{values:events,caseSensitive:true}}}]}}})});
  check(response.ok);
  const {metadata:m,dimensionHeaders:d,metricHeaders:h,rowCount,rows}=await response.json();
  check([zone,'America/Buenos_Aires'].includes(m?.timeZone)&&!m.subjectToThresholding&&!m.dataLossFromOtherRow&&
    !m.samplingMetadatas?.length&&d?.map(x=>x.name).join()==='eventName,'+field&&
    h?.map(x=>x.name).join()==='eventCount'&&Array.isArray(rows)&&rowCount===rows.length);
  return rows.map(row=>{
    const [event,slug]=row.dimensionValues.map(v=>v.value),value=row.metricValues[0].value;
    check(/^\d+$/.test(value));
    return {event,[axis==='product_slug'?'slug':'position']:slug,clicks:Number(value)};
  });
}
export async function googleClicks(period,env,request=fetch,axis='product_slug'){
  const rows=await eventCounts(period,env,request,axis,['affiliate_click','cj_click']);
  return rows && clickRows(rows,axis==='product_slug'?'slug':'position');
}

// Keep fit checks out of retailer exits, revenue and priority scores. Missing
// mappings and low-volume reports must not be interpreted as zero decisions.
export const fitLabels=Object.freeze({
  floor_mop:'Necesita fregado',floor_vacuum:'Solo aspirado',
  blind_nearby:'Control cercano',blind_remote:'Control remoto',blind_owned:'Hub propio',
  motor_direct:'Motor compatible',motor_accessory:'Necesita accesorio',motor_confirmed:'Accesorio confirmado',
  motor_unclear:'Motor en duda',motor_clear:'Comprobación reiniciada',quiz_saved_setup:'Perfil guardado'
});
export async function googleDecisions(period,env,request=fetch){
  const rows=await eventCounts(period,env,request,'cta_position',['fit_decision']);
  if(!rows?.length)return null;
  const seen=new Set();
  return rows.map(({event,position,clicks})=>{
    check(event==='fit_decision' && Object.hasOwn(fitLabels,position) && count(clicks) && !seen.has(position));
    seen.add(position);
    return {decision:position,count:clicks};
  }).sort((a,b)=>b.count-a.count);
}
export function clickRows(rows,field='slug'){
  const seen=new Set();
  check(['slug','position'].includes(field)&&Array.isArray(rows)&&rows.length<=10000);
  return rows.map(({event,[field]:value,clicks})=>{
    const id=event+'/'+value;
    check(['affiliate_click','cj_click'].includes(event)&&count(clicks)&&!seen.has(id)&&
      typeof value==='string'&&(/^[a-z0-9][a-z0-9_-]{0,99}$/.test(value)||value==='(not set)'));
    seen.add(id);
    return {event,[field]:value,clicks};
  });
}

export function combine({now,period,google,amazon,cj,clicks,positions,asins,tests=[]}){
  const current=periodFor(now);
  check(['since','before','from','through','eligible','amazonTag'].every(k=>period[k]===current[k]));
  if(amazon)amazon=amazonObservation(amazon,period,now);
  if(google)google=googleObservation(google,period,now);
  if(clicks)clicks=clickRows(clicks);
  if(positions)positions=clickRows(positions,'position');
  const issues=[];
  if(!period.eligible)issues.push('antes_de_activacion');
  if(!google)issues.push('sin_ga4');else if(!google.count)issues.push('sin_usuarios');
  if(!amazon)issues.push('sin_amazon');
  const validCJ=cj?.sales.status==='complete'&&cj.sales.unassigned===0;
  if(!validCJ)issues.push('cj_incompleto');
  const total=validCJ&&amazon?money(amazon.netUSD+cj.sales.firmUSD):null;
  const rate=usd=>period.eligible&&usd!==null?perHundred({status:'complete',unassigned:0,firmUSD:usd},google,period):null;
  const rows=new Map();
  function row(network,slug){
    const key=network+'/'+slug;
    if(!rows.has(key))rows.set(key,{network,slug,netUSD:null,orders:null,clicks:null,per100:null});
    return rows.get(key);
  }
  if(validCJ)for(const item of cj.rows)Object.assign(row('CJ',item.slug),{netUSD:item.netUSD,orders:item.orders});
  if(amazon?.products)for(const item of amazon.products){
    const slug=asins.get(item.asin)??null;
    const r=row('Amazon',slug);
    r.orders=(r.orders??0)+item.shipped;
    r.netUSD=money((r.netUSD??0)+item.netUSD);
  }
  if(period.eligible)for(const click of clicks??[]){
    if(click.slug==='(not set)')continue;
    row(click.event==='cj_click'?'CJ':'Amazon',click.slug).clicks=click.clicks;
  }
  const items=[...rows.values()].map(r=>({...r,per100:rate(r.netUSD),
    priority:!r.slug?'sin asignar':!period.eligible?'histórico':r.netUSD>0&&!r.orders?'revisar ajustes':r.netUSD>0?
      (r.orders>=3?'priorizar':'validar con más ventas'):r.netUSD<0?'revisar ajustes':
        (r.clicks>=20?'revisar el recorrido':'sin evidencia suficiente')}));
  const products=items.sort((a,b)=>Number(b.priority==='priorizar')-Number(a.priority==='priorizar')||
    (b.netUSD??0)-(a.netUSD??0)||(b.clicks??0)-(a.clicks??0));
  const trial=tests.filter(t=>t.salePriority&&amount(t.grossUSD)&&t.grossUSD>0&&Date.parse(t.validUntil)>+now&&
    !products.some(r=>r.slug===t.slug&&r.priority==='priorizar'))
    .sort((a,b)=>b.grossUSD-a.grossUSD).slice(0,4).map(({slug,grossUSD,validUntil})=>({slug,grossUSD,validUntil}));
  // Match before mapping to the catalog. Two unknown ASINs may share the unassigned row.
  const positiveAsins=amazon?.products?.filter(item=>item.shipped>0&&item.netUSD>0).length??null;
  // A net store balance still counts towards earnings without item-level proof of a sale.
  let amazonState='unknown';
  if(period.eligible&&amazon){
    if(amazon.netUSD>0&&amazon.shipped>0){
      amazonState=positiveAsins===null?'summary':positiveAsins>0?'confirmed':'review';
    }else{
      amazonState=amazon.netUSD>0||amazon.products?.some(item=>item.netUSD>0)?'review':'none';
    }
    if(amazonState==='review')issues.push('amazon_ajustes');
    if(amazonState==='summary')issues.push('amazon_resumen');
  }
  // Evidence for this exact window only. Never pair one order's SID with another's commission.
  const milestone={
    cj:!period.eligible||!validCJ?'unknown':cj.sales.positiveFirm>0?'confirmed':cj.sales.positivePending>0?'pending':'none',
    amazon:amazonState,
    cjWithEntry:period.eligible&&validCJ?cj.sales.positiveWithLink:null,
    cjConfirmed:period.eligible&&validCJ?cj.sales.positiveFirm:null,
    cjPending:period.eligible&&validCJ?cj.sales.positivePending:null
  };
  return {asOf:now.toISOString(),period,issues,milestone,users:google?.count??null,googleAt:google?.checkedAt??null,amazonAt:amazon?.checkedAt??null,
    amazon:amazon?{netUSD:amazon.netUSD,per100:rate(amazon.netUSD),shipped:amazon.shipped,orders:amazon.orders,
      clicks:amazon.clicks,allClicks:amazon.allClicks,hasDetail:!!amazon.products,positiveAsins}:null,
    cj:cj?{firmUSD:validCJ?cj.sales.firmUSD:null,pendingUSD:cj.sales.pendingUSD,originals:cj.sales.originals,
      per100:validCJ?rate(cj.sales.firmUSD):null,unassigned:cj.sales.unassigned}:null,
    netUSD:total,per100:rate(total),products,trial,clickDetail:!!clicks&&period.eligible,
    positions:period.eligible&&positions?positions.sort((a,b)=>b.clicks-a.clicks):null};
}

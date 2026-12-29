import {property} from './income.mjs';

const names=['page_view','list_add','affiliate_click','cj_click'];
const count=n=>Number.isSafeInteger(n)&&n>=0;
const requireData=ok=>{if(!ok)throw Error('invalid_page_flow');};
const zero=()=>Object.fromEntries(names.map(key=>[key,0]));
const unknown='(other pages)';

// Never copy arbitrary paths from Google to a local report. Only canonical
// public routes from the built sitemap and the fixed tools have labels.
export function sitePaths(xml=''){
  const paths=new Set(['/','/quiz/','/cart/','/compare/','/search/']);
  for(const [,path] of xml.matchAll(/<loc>https:\/\/flowhome\.dev(\/(?:[a-z0-9-]+\/)+)<\/loc>/g)){
    if(path.length<=240)paths.add(path);
  }
  return paths;
}

export function validatePages(input,paths){
  requireData(input?.complete===true&&Array.isArray(input.rows)&&input.rows.length>0&&
    input.rows.length===input.rowCount&&input.rowCount<=10000&&paths instanceof Set);
  const groups=new Map(),totals=zero(),seen=new Set();
  for(const {path,event,count:n} of input.rows){
    requireData(typeof path==='string'&&names.includes(event)&&count(n)&&!seen.has(event+'|'+path));
    seen.add(event+'|'+path);
    const key=paths.has(path)?path:unknown;
    if(!groups.has(key))groups.set(key,zero());
    groups.get(key)[event]+=n;
    totals[event]+=n;
  }
  for(const e of names)requireData(count(totals[e])&&totals[e]===input.totals?.[e]);
  const rows=[...groups].flatMap(([path,values])=>names.filter(event=>values[event]>0)
    .map(event=>({path,event,count:values[event]})));
  requireData(rows.length>0);
  return {complete:true,totals,rowCount:rows.length,rows};
}

export async function googlePages(period,env,paths,request=fetch){
  if(!period.eligible||env.FLOWHOME_GA4_PROPERTY_ID!==property||!env.FLOWHOME_GA4_ACCESS_TOKEN)return null;
  const query=async fields=>{
    const response=await request('https://analyticsdata.googleapis.com/v1beta/properties/'+property+':runReport',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),
      headers:{Authorization:'Bearer '+env.FLOWHOME_GA4_ACCESS_TOKEN,'Content-Type':'application/json'},
      body:JSON.stringify({dateRanges:[{startDate:period.from,endDate:period.through}],limit:10000,
        dimensions:fields.map(name=>({name})),metrics:[{name:'eventCount'}],
        dimensionFilter:{andGroup:{expressions:[
          {filter:{fieldName:'hostName',stringFilter:{matchType:'EXACT',value:'flowhome.dev',caseSensitive:true}}},
          {filter:{fieldName:'eventName',inListFilter:{values:names,caseSensitive:true}}},
        ]}}})
    });
    requireData(response.ok);
    const {metadata:m,dimensionHeaders:d,metricHeaders:h,rowCount,rows}=await response.json();
    requireData(['America/Argentina/Buenos_Aires','America/Buenos_Aires'].includes(m?.timeZone)&&
      !m.subjectToThresholding&&!m.dataLossFromOtherRow&&!m.samplingMetadatas?.length&&
      !m.schemaRestrictionResponse?.activeMetricRestrictions?.length&&
      d?.map(x=>x.name).join()===fields.join()&&h?.length===1&&h[0].name==='eventCount'&&
      Array.isArray(rows)&&rows.length===rowCount&&rowCount>0&&rowCount<=10000);
    return rows.map(({dimensionValues:values,metricValues:metrics})=>{
      const event=values?.[0]?.value,value=metrics?.[0]?.value;
      requireData(names.includes(event)&&values.length===fields.length&&metrics?.length===1&&
        typeof value==='string'&&/^\d+$/.test(value)&&count(Number(value)));
      return {event,count:Number(value),path:values[1]?.value};
    });
  };
  // Totals use the same dates, events and hostname, without a page dimension.
  const summary=await query(['eventName']);
  const totals=zero(),seen=new Set();
  for(const {event,count} of summary){
    requireData(!seen.has(event));seen.add(event);totals[event]=count;
  }
  const rows=await query(['eventName','pagePath']);
  return validatePages({complete:true,totals,rowCount:rows.length,rows},paths);
}

export function pageFlow(input,clicks,positions){
  if(!input)return null;
  for(const detail of [clicks,positions]){
    if(detail==null)continue;
    for(const event of ['affiliate_click','cj_click']){
      if(detail.reduce((a,r)=>a+(r.event===event?r.clicks:0),0)!==input.totals[event])return null;
    }
  }
  const byPage=new Map();
  for(const {path,event,count} of input.rows){
    if(!byPage.has(path))byPage.set(path,zero());
    byPage.get(path)[event]+=count;
  }
  const rows=[...byPage].map(([path,v])=>({
    path,views:v.page_view,saves:v.list_add,amazon:v.affiliate_click,cj:v.cj_click,
    exitsPer100Views:v.page_view?Math.round(10000*(v.affiliate_click+v.cj_click)/v.page_view)/100:null,
  })).sort((a,b)=>b.amazon+b.cj-a.amazon-a.cj||b.views-a.views||a.path.localeCompare(b.path));
  return {totals:input.totals,rows};
}

export function pageFlowText(report){
  const lines=['## Visitas a páginas y salidas a tiendas',''];
  if(!report)return [...lines,'Sin desglose de páginas conciliado con los totales de Analytics para este corte.',''];
  return [...lines,'La página indica dónde se produjo cada evento. Las salidas pueden repetirse y no acreditan compras. No se reparten comisiones entre páginas.','',
    '| Ruta | Vistas | Guardados | Amazon | CJ | Salidas por 100 vistas |','| --- | ---: | ---: | ---: | ---: | ---: |',
    ...report.rows.map(x=>'| '+[x.path===unknown?'Otras páginas':x.path,x.views,x.saves,x.amazon,x.cj,
      x.exitsPer100Views?.toLocaleString('es-AR')??'Sin base'].join(' | ')+' |'),''];
}

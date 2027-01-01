// Read aggregate product-page totals only. No queries, visitors or other properties.
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {mkdir} from 'node:fs/promises';
import {writeLocal} from '../lib/commerce-atomic.mjs';

const site='https://flowhome.dev/';
export async function searchSnapshot({now,token,domain=false,send=fetch}){
  if(!token)throw Error('unavailable');
  const property=domain?'sc-domain:flowhome.dev':site;
  const endpoint='https://www.googleapis.com/webmasters/v3/sites/'+encodeURIComponent(property)+'/searchAnalytics/query';
  const pacific=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
  const day=offset=>new Date(Date.parse(pacific)-offset*86400000).toISOString().slice(0,10);
  async function query(body){
    const res=await send(endpoint,{method:'POST',redirect:'error',signal:AbortSignal.timeout(12000),
      headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
      body:JSON.stringify({type:'web',dataState:'final',...body})});
    if(!res.ok)throw Error('search_unavailable');
    const result=await res.json();
    if(!result||result.error||!Array.isArray(result.rows??[]))throw Error('invalid_search_data');
    return result.rows??[];
  }
  // Find the latest closed day with data for the property. Do not invent empty days.
  const dates=await query({startDate:day(12),endDate:day(1),dimensions:['date'],rowLimit:12});
  const available=new Set(dates.map(r=>r?.keys?.[0]));
  const last=Array.from({length:12},(_,i)=>i+1).find(n=>available.has(day(n)));
  if(!last)throw Error('no_recent_search_data');
  async function windowFor(end) {
    const from=day(end+27),through=day(end);
    const rows=await query({startDate:from,endDate:through,dimensions:['page','country'],aggregationType:'byPage',rowLimit:1000,
      dimensionFilterGroups:[{groupType:'and',filters:[
        {dimension:'country',operator:'equals',expression:'USA'},
        {dimension:'page',operator:'contains',expression:site+'product/'}
      ]}]});
    if(rows.length>=1000)throw Error('truncated');
    const pages=[];
    for(const r of rows){
      const url=r?.keys?.[0];
      if(typeof url!=='string'||!url.startsWith(site+'product/')||r.keys[1]?.toUpperCase()!=='USA')continue;
      const path=url.slice(site.length-1);
      if(!/^\/product\/[a-z0-9-]+\/$/.test(path))continue;
      if(!Number.isSafeInteger(r.impressions)||!Number.isSafeInteger(r.clicks)||r.clicks<0||r.clicks>r.impressions||
          !Number.isFinite(r.position)||r.position<=0||pages.some(x=>x.path===path))throw Error('invalid_row');
      pages.push({path,impressions:r.impressions,clicks:r.clicks,position:r.position});
    }
    return {country:'USA',type:'web',site,from,through,pages};
  }
  return {current:await windowFor(last),previous:await windowFor(last+28)};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{
    const data=await searchSnapshot({now:new Date(),token:process.env.FLOWHOME_SEARCH_ACCESS,
      domain:process.env.FLOWHOME_SEARCH_DOMAIN==='true'});
    const dir=fileURLToPath(new URL('../../reports/commerce/',import.meta.url));
    await mkdir(dir,{recursive:true});
    await writeLocal(resolve(dir,'us-search.local.json'),data);
  }catch{console.error('Search snapshot unavailable. Existing data retains its original expiry.');process.exitCode=1;}
}

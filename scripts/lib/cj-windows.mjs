// Opt-in, local, read-only client. The API token never reaches Node, the reports or the website.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile, lstat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join, isAbsolute } from 'node:path';
import { isSwitchBotBase } from '../../src/lib/cj-switchbot-link.ts';
const exec = promisify(execFile);
const merchant='5661292';

export async function windowsCJClient(project,config) {
  if(process.platform!=='win32' || config?.advertiserId!==merchant ||
    !/^[1-9]\d{0,17}$/.test(config?.publisherCompanyId??'') ||
    !isAbsolute(process.env.LOCALAPPDATA??''))return null;
  const manifest=join(project,'reports/commerce/cj-windows.local.json');
  let raw;
  try{raw=await readFile(manifest,'utf8');}catch(e){if(e.code==='ENOENT')return null;throw e;}
  const binding=JSON.parse(raw.replace(/^\uFEFF/,''));
  if(binding.enabled!==true)return null;
  if(binding.publisherCompanyId!==config.publisherCompanyId||binding.websiteId!==config.websiteId||
    !/^[a-f0-9]{64}$/.test(binding.sha256??''))throw Error('unverified_client');
  const file=join(process.env.LOCALAPPDATA,'FlowHome','CJ','FlowHomeCJ.exe');
  const info=await lstat(file);
  if(!info.isFile()||info.isSymbolicLink()||info.size>1000000||
    createHash('sha256').update(await readFile(file)).digest('hex')!==binding.sha256)
    throw Error('unverified_client');
  return async page=>{
    const links=page==='product-links' && binding.productLinks===true && /^[1-9]\d{0,17}$/.test(config.websiteId);
    if(!links && (!Number.isInteger(page)||page<0||page>10))throw Error('invalid_page');
    const args=links?['--product-links',config.websiteId]:page?['--products',config.publisherCompanyId,String(page)]:['--relationship',config.publisherCompanyId];
    const {stdout}=await exec(file,args,{windowsHide:true,timeout:24000,maxBuffer:2500000,shell:false,
      env:{SystemRoot:process.env.SystemRoot,WINDIR:process.env.WINDIR,USERPROFILE:process.env.USERPROFILE,
        LOCALAPPDATA:process.env.LOCALAPPDATA,APPDATA:process.env.APPDATA,TEMP:process.env.TEMP,TMP:process.env.TMP}});
    return JSON.parse(stdout);
  };
}

function failure(result) {
  const state=['unknown','not_confirmed','credentials_required','query_error','client_error'].includes(result?.status)
    ?result.status:'unavailable';
  return result?.status==='http_error' && [401,403,429].includes(result.code)?'http_'+result.code:state;
}
export async function checkSwitchBot(client,now) {
  const summary={checkedAt:new Date(now).toISOString(),status:'unavailable',usdRecords:null};
  try{
    const relation=await client(0);
    if(relation?.status!=='joined')return {...summary,status:failure(relation)};
    summary.status='joined';
    summary.feed='unavailable';
    const seen=new Set();
    let total,latest=0,us=0,fresh=0,inStock=0;
    for(let page=1;page<=10;page++){
      const response=await client(page);
      if(response?.status!=='products')return {...summary,feed:failure(response)};
      const group=response.data?.shoppingProducts;
      if(!Number.isSafeInteger(group?.totalCount)||group.totalCount<0||group.totalCount>1000||
        (total!==undefined && group.totalCount!==total)||!Array.isArray(group.resultList)||
        group.count!==group.resultList.length||group.count!==Math.min(100,group.totalCount-seen.size))return {...summary,feed:'incomplete'};
      total=group.totalCount;
      for(const row of group.resultList) {
        if(typeof row?.id!=='string'||!row.id.trim()||seen.has(row.id)||row.isDeleted!==false||
          String(row.advertiserId)!==merchant||row.price?.currency!=='USD')return {...summary,feed:'incomplete'};
        seen.add(row.id);
        if(row.targetCountry!=='US'||String(row.brand).trim().toLowerCase()!=='switchbot')continue;
        us++;
        const stamp=Date.parse(row.lastUpdated);
        if(!Number.isFinite(stamp)||stamp>+now)continue;
        latest=Math.max(latest,stamp);
        if(+now-stamp>=86400000||!Number.isFinite(Number(row.price.amount))||!(Number(row.price.amount)>0))continue;
        fresh++;
        if(String(row.availability).toUpperCase().replaceAll(' ','_')==='IN_STOCK')inStock++;
      }
      if(seen.size===total)return {...summary,feed:'complete',usdRecords:total,usRecords:us,
        latestUpdate:latest?new Date(latest).toISOString():null,freshRecords:fresh,inStockFresh:inStock};
    }
    return {...summary,feed:'incomplete'};
  } catch {return summary;}
}
export async function checkProductLinks(client,config,binding,now) {
  const blocked={status:'unconfirmed'};
  try {
    const data=await client('product-links');
    if(data?.status!=='links')return {status:failure(data)};
    if(!Array.isArray(data.rows)||data.total!==data.rows.length||data.returned!==data.total||data.total>100)return blocked;
    const matches=data.rows.filter(r=>r.adId==='15037301');
    const [r]=matches;
    // No coupon-bearing, country-restricted, time-limited or substitute creatives.
    if(matches.length!==1 || r.advertiser!==merchant || config.advertiserId!==merchant ||
      r.deep!=='true' || r.relationship!=='joined' || r.linkType!=='Text Link' ||
      r.name!=='SwitchBot Homepage' || r.destination!=='https://switchbot.vip/3hCWwVY' ||
      r.promotion!=='N/A' || r.coupon!=='' || r.start!=='' || r.end!=='' ||
      !['null','US'].includes(r.countries) || !/^[1-9]\d{0,17}$/.test(config.websiteId??'') ||
      !isSwitchBotBase(r.click,config.websiteId) || Number(r.click.split('-').at(-1))>+now)return blocked;
    return {status:'ready',base:r.click,binding,observedAt:now.toISOString(),validUntil:new Date(+now+86400000).toISOString()};
  } catch {return blocked;}
}
export async function windowsCJReport(project,config,now,localProductLinks) {
  try {
    const client=await windowsCJClient(project,config);
    if(!client)return null;
    const summary=await checkSwitchBot(client,now);
    if(localProductLinks && summary.status==='joined'){
      summary.productLinks=await checkProductLinks(client,config,localProductLinks,now);
    }
    return summary;
  } catch {return {status:'check_local_client',checkedAt:new Date(now).toISOString(),usdRecords:null};}
}

import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {lstat,readFile} from 'node:fs/promises';
import {join,isAbsolute} from 'node:path';
import {createHash} from 'node:crypto';
import {windowsCJClient} from './cj-windows.mjs';
import {acceptProduct,sameCode} from './switchbot-cj.mjs';
import {switchBotSlug} from '../../src/lib/cj-switchbot-link.ts';
import {digest} from './commerce-cycle-core.mjs';

const exec=promisify(execFile);
const day=86400000;
const ensure=ok=>{if(!ok)throw Error('unverified_cj_source');};
const lists=['56180','60802'];
const hash=async path=>createHash('sha256').update(await readFile(path)).digest('hex');

// The original CJ client and binding are prerequisites, not replaced by this client.
export async function reportsClient(project,config) {
  const {switchBotCJ:cj}=config;
  ensure(config.localProductLinks && await windowsCJClient(project,cj) && isAbsolute(process.env.LOCALAPPDATA));
  const meta=JSON.parse(await readFile(join(project,'reports/commerce/cj-reports.local.json'),'utf8'));
  ensure(/^flowhome-reports-[0-9a-f]{32}\.exe$/.test(meta.file));
  const file=join(process.env.LOCALAPPDATA,'FlowHome/CJ',meta.file);
  const stat=await lstat(file);
  ensure(stat.isFile()&&!stat.isSymbolicLink()&&stat.size<1000000&&await hash(file)===meta.sha256&&
    await hash(join(project,'scripts/windows/FlowHomeCJ.cs'))===meta.source);
  return async (op,...values)=>{
    const expected={sales:'sales',terms:'terms',catalog:'products',items:'list'}[op];
    ensure(expected&&['sales','terms','catalog','items'].includes(op));
    const scope=op==='items'?[]:op==='catalog'?[cj.publisherCompanyId,cj.websiteId]:[cj.publisherCompanyId];
    const {stdout}=await exec(file,['--'+op,...scope,...values],{windowsHide:true,shell:false,maxBuffer:2500000,timeout:25000,
      env:Object.fromEntries(['SystemRoot','WINDIR','USERPROFILE','APPDATA','LOCALAPPDATA','TEMP','TMP'].map(k=>[k,process.env[k]]))});
    const result=JSON.parse(stdout);
    ensure(result.status===expected&&result.data);
    return result.data;
  };
}

async function itemSet(client,id) {
  const set=new Set(),pages=new Set();
  let page;
  for(let n=0;n<50;n++) {
    const {itemList}=await client('items',id,...(page?[page]:[]));
    const items=itemList?.items;
    ensure(itemList?.id===id&&Array.isArray(items?.records)&&items.records.length<=100);
    for(const r of items.records) {
      ensure(typeof r?.sku==='string'&&r.sku.length<=200&&r.sku.trim().length>0);
      set.add(r.sku);
    }
    page=items.nextPage;
    if(page===null){ensure(set.size>0);return set;}
    ensure(typeof page==='string'&&/^[A-Za-z0-9+/=._-]{1,1500}$/.test(page)&&!pages.has(page));
    pages.add(page);
  }
  throw Error('incomplete_item_list');
}
export async function activeTerms(client,tracked,binding,now) {
  const data=(await client('terms')).publisher?.contracts;
  ensure(Array.isArray(data?.resultList)&&data.totalCount===data.count&&data.count===data.resultList.length);
  const contracts=data.resultList.filter(c=>c.status==='ACTIVE');
  const [c]=contracts;
  ensure(contracts.length===1&&c.advertiserId==='5661292'&&Date.parse(c.startTime)<=+now&&
    (c.endTime===null||Date.parse(c.endTime)>+now)&&c.programTerms?.actionTerms?.length===1);
  const [action]=c.programTerms.actionTerms;
  ensure(action.actionTracker?.type==='item_sale'&&action.performanceIncentives?.length===0&&
    Number.isInteger(action.referralPeriod)&&action.referralPeriod>=0&&action.commissions?.length===3);
  const rates=new Map(),members=new Map();
  for(const r of action.commissions) {
    const id=r.itemList===null?'base':r.itemList?.id;
    const bps=Math.round(r.rate?.value*100);
    ensure((id==='base'||lists.includes(id))&&!rates.has(id)&&r.situation===null&&r.promotionalProperties?.length===0&&
      r.isViewThrough===false&&r.rate?.type==='PERCENT'&&r.rate.currency===null&&
      Number.isInteger(bps)&&bps>=0&&bps<=10000&&bps/100===r.rate.value);
    rates.set(id,bps);
  }
  ensure(rates.get('base')>0);
  for(const id of lists)members.set(id,await itemSet(client,id));
  const variants=tracked.map(t=>{
    const matching=lists.filter(id=>members.get(id).has(t.sku));
    ensure(matching.length<2&&tracked.filter(x=>x.sku===t.sku||x.variantId===t.variantId).length===1);
    const basis=matching[0]??'base';
    return {slug:switchBotSlug(t.handle,t.variantId),variantId:t.variantId,sku:t.sku,basis,bps:rates.get(basis)};
  });
  return {schemaVersion:1,network:'CJ',program:'switchbot-cj-us',status:'active',origin:'https://programs.api.cj.com',
    market:'US',currency:'USD',binding,observedAt:now.toISOString(),
    validUntil:new Date(Math.min(+now+day,c.endTime?Date.parse(c.endTime):Infinity)).toISOString(),
    baseBps:rates.get('base'),days:action.referralPeriod,variants,
    lists:lists.map(id=>({id,bps:rates.get(id),count:members.get(id).size,digest:digest([...members.get(id)].sort())}))};
}

// Private observations only. Validate an exact CJ product link as well as
// the active Link Search creative before making a card available in the simulator.
export async function readPrices(client,cj,tracked,now) {
  const config={websiteId:cj.websiteId,validUntil:new Date(+now+day).toISOString(),
    approvedTrackingHosts:['www.anrdoezrs.net','www.dpbolvw.net','www.jdoqocy.com','www.kqzyfj.com','www.tkqlhce.com']};
  const seen=new Set(),rows=[];
  let total,latest=0,current=0;
  for(let i=1;i<=10;i++) {
    const p=(await client('catalog',String(i))).shoppingProducts;
    ensure(Array.isArray(p?.resultList)&&p.resultList.length===p.count&&Number.isInteger(p.totalCount)&&p.totalCount<=1000&&
      p.totalCount>=0&&(total===undefined||total===p.totalCount)&&p.count===Math.min(100,p.totalCount-seen.size));
    total=p.totalCount;
    for(const item of p.resultList) {
      ensure(typeof item?.id==='string'&&item.id.length&&!seen.has(item.id)&&item.advertiserId==='5661292'&&item.isDeleted===false);
      seen.add(item.id);
      const stamp=Date.parse(item.lastUpdated);
      if(stamp>0&&stamp<=+now){
        latest=Math.max(latest,stamp);
        if(+now-stamp<day)current++;
      }
      let r;
      try{r=acceptProduct(item,config,now);}catch{continue;}
      if(!r)continue;
      const t=tracked.find(t=>t.handle===r.handle&&t.variantId===r.variantId&&sameCode(r.gtin,t.sku));
      if(!t)continue;
      ensure(!rows.some(x=>x.variantId===t.variantId));
      rows.push({variantId:t.variantId,sku:t.sku,handle:t.handle,stock:r.stock,price:r.price,
        observedAt:r.observedAt,validUntil:r.validUntil,title:r.title});
    }
    if(total===seen.size)break;
  }
  ensure(total===seen.size);
  return {status:'complete',total,current,latest:latest?new Date(latest).toISOString():null,rows};
}

import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readProducts} from '../lib/content-utils.mjs';
import {productKey} from '../lib/commerce-cycle-core.mjs';
import {checkProductLinks} from '../lib/cj-windows.mjs';
import {readSwitchBotCJ,sameCode} from '../lib/switchbot-cj.mjs';
import {collectMarket} from '../lib/commerce-market.mjs';
import {fetchSource} from '../commerce-cycle.mjs';
import {switchBotStore} from '../lib/switchbot-store.mjs';
import {key,permitted,policy,publicOffers,store} from './public-offers.mjs';
import cycle from '../../data/commerce-cycle.json' with {type:'json'};
import market from '../../data/commerce-market.json' with {type:'json'};
import profiles from '../../data/market-preview.json' with {type:'json'};

function check(ok) { if(!ok) throw Error('catalog_check_failed'); }

// Preferred source. Product identity comes from the reviewed variant and GTIN.
// Never fall through from an empty or stale CJ feed to reading the store.
export async function readFeed(p,pid,env,now,request=fetch) {
  check(permitted(p,pid,now) && p.source==='cj');
  const config={enabled:true,advertiserId:'5661292',publisherCompanyId:env.CJ_COMPANY_ID,websiteId:pid,
    rightsEvidence:p.evidenceRef,validUntil:p.expiresAt,
    approvedTrackingHosts:['www.anrdoezrs.net','www.dpbolvw.net','www.jdoqocy.com','www.kqzyfj.com','www.tkqlhce.com']};
  const feed=await readSwitchBotCJ(config,now,{FLOWHOME_CJ_SWITCHBOT_READ_APPROVED:'true',FLOWHOME_CJ_TOKEN:env.CJ_TOKEN},request);
  check(feed.status==='received');
  const rows=[];
  for(const item of feed.items) {
    const t=store.tracked.find(t=>t.variantId===item.variantId && t.handle===item.handle && sameCode(item.gtin,t.sku));
    if(!t || !p.approvedVariants.includes(t.variantId) || !['IN_STOCK','OUT_OF_STOCK'].includes(item.stock)) continue;
    const template=cycle.switchBotCJ.templates.find(c=>c.variantId===t.variantId && c.sku===t.sku && c.pack===t.variant && c.handle===t.handle && c.slug===t.catalogReference);
    const profile=profiles.find(c=>c.storeId==='switchbot' && c.variantId===t.variantId && c.sku===t.sku && c.variant===t.variant && c.handle===t.handle && t.catalogReference.startsWith('study-'));
    if(!template && !profile) continue;
    const data={id:t.variantId,sku:t.sku,variant:t.variant,handle:t.handle,observedAt:item.observedAt,validUntil:item.validUntil,
      model:template?.model??item.title,pack:template?.packLabel??(t.variant==='Default Title'?'Standard model':t.variant)};
    if(!item.available) { rows.push({...data,available:false}); continue; }
    rows.push({...data,available:true,cents:Math.round(item.price*100),name:template?.name??item.title,
      purpose:template?.purpose??profile?.tip,category:template?.category??profile?.category,
      conditions:template?.conditions||'Confirm the selected option at SwitchBot US.'});
  }
  return {checkedAt:now.toISOString(),rows};
}

export async function collectBatch(cj,p,pid,clock=()=>new Date(),fetcher=fetchSource,feed=null) {
  const now=new Date(cj.checkedAt), age=+clock()-now;
  check(permitted(p,pid,now) && permitted(p,pid,clock()) && cj.status==='joined' &&
    cj.pid===pid && age>=0 && age<300000 && now.toISOString()===cj.checkedAt);
  const binding='us-'+p.evidenceRef;
  const config={...cycle,localProductLinks:binding,switchBotCJ:{...cycle.switchBotCJ,websiteId:pid}};
  const grant=await checkProductLinks(()=>cj.links,config.switchBotCJ,binding,now);
  check(grant.status==='ready');
  if(p.source==='links'){
    check(feed===null);
    const validUntil=new Date(Math.min(Date.parse(p.expiresAt),Date.parse(grant.validUntil))).toISOString();
    const batch={version:1,source:'links',approval:p.evidenceRef,observedAt:cj.checkedAt,validUntil,
      base:grant.base,rows:p.approvedVariants.map(id=>({id}))};
    publicOffers(batch,p,pid,clock());
    return batch;
  }
  if(p.source==='cj') {
    check(feed?.checkedAt===cj.checkedAt && Array.isArray(feed.rows) && feed.rows.length>0);
    const validUntil=new Date(Math.min(Date.parse(p.expiresAt),Date.parse(grant.validUntil),
      Math.max(...feed.rows.map(r=>Date.parse(r.validUntil))))).toISOString();
    const batch={version:1,source:'cj',approval:p.evidenceRef,observedAt:cj.checkedAt,validUntil,base:grant.base,rows:feed.rows};
    const view=publicOffers(batch,p,pid,clock());
    check(view.products.length+view.unavailable.length>0);
    return batch;
  }
  const tracked=store.tracked.filter(t=>p.approvedVariants.includes(t.variantId));
  const registry={...market,stores:[{...store,tracked,collection:null}]};
  const allowed=new Set(['/robots.txt',...tracked.flatMap(t=>['/products/'+t.handle,'/products/'+t.handle+'.js'])]);
  const read=(source,options)=>{
    const u=new URL(source.url);
    check(u.origin==='https://us.switch-bot.com' && allowed.has(u.pathname) && !u.search && !u.hash);
    return fetcher(source,{...options,authorizedUSStore:pid});
  };
  const observations=await collectMarket(registry,config,now,read);
  const state={market:observations,cjAccount:{status:'joined',checkedAt:cj.checkedAt,productLinks:grant},
    catalogIdentities:Object.fromEntries(readProducts().map(t=>[t.slug,productKey(t.brand,t.model??t.name)]))};
  const result=switchBotStore(state,config,registry,profiles,clock());
  check(result.status==='ready');
  const rows=[...result.products,...result.unavailable].map(item=>{
    const t=tracked.find(t=>t.catalogReference.replace(/^study-/,'')===item.slug);
    const data={id:t.variantId,sku:t.sku,variant:t.variant,handle:t.handle,model:item.model,pack:item.pack};
    if(item.available===false) return {...data,available:false};
    return {...data,available:true,name:item.name,purpose:item.purpose,conditions:item.conditions,
      category:item.category,cents:Math.round(item.price*100)};
  });
  const validUntil=new Date(Math.min(Date.parse(p.expiresAt),Date.parse(grant.validUntil),
    ...[...result.products,...result.unavailable].map(i=>Date.parse(i.validUntil)))).toISOString();
  const batch={version:1,source:'store',approval:p.evidenceRef,observedAt:cj.checkedAt,validUntil,base:grant.base,rows};
  const verified=publicOffers(batch,p,pid,clock());
  check(verified.products.every((item,i)=>item.url===result.products[i].url));
  return batch;
}

export async function putKV(batch,p,env,now,send=fetch) {
  const {CF_ACCOUNT_ID:account,CF_NAMESPACE_ID:ns,CF_KV_TOKEN:token,WEBSITE_ID:pid}=env;
  check([account,ns].every(v=>typeof v==='string' && /^[0-9a-f]{32}$/.test(v)) && token && permitted(p,pid,now));
  // A failed run replaces the previous batch with an inert marker rather than renewing it.
  if(batch) publicOffers(batch,p,pid,now);
  const expiration=Math.floor((batch?Date.parse(batch.validUntil):+now+3600000)/1000);
  check(expiration>+now/1000+60);
  const endpoint='https://api.cloudflare.com/client/v4/accounts/'+account+'/storage/kv/namespaces/'+ns+'/values/'+key;
  const reply=await send(endpoint+'?expiration='+expiration,{method:'PUT',redirect:'error',signal:AbortSignal.timeout(20000),
    headers:{Authorization:'Bearer '+token,'Content-Type':'application/octet-stream'},
    body:JSON.stringify(batch??{version:0})});
  check(reply.ok && (await reply.json()).success===true);
}

async function run(op,env) {
  const pid=env.WEBSITE_ID;
  check(env.GITHUB_ACTIONS==='true' && env.GITHUB_REPOSITORY==='manuberrocal-ai/flowhome' &&
    env.GITHUB_REF==='refs/heads/main' && permitted(policy,pid,new Date()));
  if(op==='preflight') return;
  const dir=env.RUNNER_TEMP;
  const load=async f=>JSON.parse(await readFile(resolve(dir,f),'utf8'));
  if(op==='feed') {
    if(policy.source==='cj') {
      const cj=await load('us-cj.json');
      const feed=await readFeed(policy,pid,env,new Date(cj.checkedAt));
      await writeFile(resolve(dir,'us-feed.json'),JSON.stringify(feed),{flag:'wx',mode:0o600});
    }
    return;
  }
  if(op==='collect') {
    const batch=await collectBatch(await load('us-cj.json'),policy,pid,undefined,undefined,
      policy.source==='cj'?await load('us-feed.json'):null);
    await writeFile(resolve(dir,'us-offers.json'),JSON.stringify(batch),{flag:'wx',mode:0o600});
    console.log('Verified variants: '+batch.rows.length+'/'+policy.approvedVariants.length);
    if(batch.rows.length<policy.approvedVariants.length) console.warn('::warning::Unconfirmed variants were omitted.');
    return;
  }
  check(op==='upload' || op==='suspend');
  await putKV(op==='suspend'?null:await load('us-offers.json'),policy,env,new Date());
}

if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  run(process.argv[2],process.env).catch(()=>{
    console.error('Catalog operation blocked. Review rights, CJ, store checks or KV access.');
    process.exitCode=1;
  });
}

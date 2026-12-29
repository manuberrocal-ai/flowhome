import { mkdir, readFile, unlink } from 'node:fs/promises';
import { writeLocal as atomic } from './commerce-atomic.mjs';
import { join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import { scheduleSlot } from '../daily-schedule.mjs';
import { amazonConfiguration } from './amazon-creators.mjs';
import { digest, publicCatalog } from './commerce-cycle-core.mjs';
import { loadCommerceConfig } from './commerce-config.mjs';
import { marketReport } from './commerce-market.mjs';
import { switchBotReport } from './switchbot-sync.mjs';
import { cjAccess } from './switchbot-cj.mjs';
import { catalogCare, lookupAccess, lookupIds } from './catalog-care.mjs';
import { loadSources, sourceReport } from './catalog-sources.mjs';
import { readProducts, readDeals } from './content-utils.mjs';

export function nextRefresh(last, config, now = new Date()) {
  const at = Date.parse(last);
  if (!Number.isFinite(at)) return now;
  if (config.intervalHours !== 24) return new Date(at + config.intervalHours * 3600000);
  // Find the next wall-clock slot, including after sleep or a time-zone offset change.
  const fmt = new Intl.DateTimeFormat('en-GB', {timeZone:config.timezone, hour:'2-digit', minute:'2-digit', hourCycle:'h23'});
  const [h,m] = fmt.format(at).split(':').map(Number);
  const [hour,minute] = config.runTime.split(':').map(Number);
  const delta = (hour*60+minute-h*60-m+1440)%1440 || 1440;
  const candidate = Math.floor(at / 60000) * 60000 + delta*60000;
  if (fmt.format(candidate)===config.runTime) return new Date(candidate);
  for (let n=-180; n<=180; n++) {
    const t = new Date(candidate+n*60000);
    if (+t>at && scheduleSlot(t,config.timezone,config.runTime).due) return t;
  }
  return new Date(candidate);
}

async function read(path, fallback) {
  try { return JSON.parse(await readFile(path,'utf8')); }
  catch (e) { if (e.code==='ENOENT') return fallback; throw e; }
}
const paths = project => {
  const dir=join(project,'reports','commerce');
  return {dir,status:join(dir,'watch.json'),stop:join(dir,'stop.json')};
};
export async function commerceStatus(project,now) {
  const {dir,status}=paths(project);
  const config=await loadCommerceConfig(project);
  const state=await read(join(dir,'state.json'),{});
  const report=await read(join(dir,'report.json'),{});
  const watch=await read(status,{});
  // A concurrent heartbeat may have been committed while reading the catalog.
  now ??= new Date();
  const hasHeartbeat=+now-Date.parse(watch.heartbeat)>=0 && +now-Date.parse(watch.heartbeat)<150000;
  let running=false;
  if (watch.running && Number.isInteger(watch.pid) && watch.pid>0 && hasHeartbeat) {
    try { process.kill(watch.pid,0); running=true; } catch { /* no live owner */ }
  }
  const listings=publicCatalog(state,config,now).products;
  const market=marketReport(state,config,now);
  const registry=await read(join(project,'data/commerce-market.json'),null);
  const profiles=await read(join(project,'data/market-preview.json'),[]);
  const checks=switchBotReport(state,config,market,[],now,registry,profiles);
  const catalog=readProducts(project);
  const permission=lookupAccess(process.env);
  const lookup=permission==='ready' && state.identityKey===digest([permission,lookupIds(catalog)]) ? state.identityCheck : null;
  const sources=sourceReport(await loadSources(project),state.retailSources,catalog,now);
  const care=catalogCare({catalog,deals:readDeals(project),market,views:listings,sources,changes:state.storeChanges,lookup,now});
  return {running,pid:running?watch.pid:null,heartbeat:watch.heartbeat??null,watchMode:running?watch.mode:null,
    lastCheck:watch.result??null,lastEvaluation:state.lastRunAt??null,lastNetworkAttempt:state.lastNetworkAt??null,
    nextScheduledCheck:nextRefresh(state.lastNetworkAt,config,now).toISOString(),zone:config.timezone,
    sources:(state.outcomes??[]).map(({source,status,rows,relevant})=>({source,status,rows,relevant})),
    commercialSources:config.commercialSources.length,reviewedMappings:config.approvedProducts.length,
    creatorsConfiguration:amazonConfiguration().status,creatorsEntitlement:'not_verified',
    amazonRequests:report.maintenance?.identityBatches??0,identityAccess:permission,maintenance:care.summary,
    switchBotCJ:{status:state.switchBotCJ?.status??'disabled',fetched:state.switchBotCJ?.fetched??0,
      readerAccess:cjAccess(config.switchBotCJ,now,process.env),deliveryEnabled:config.switchBotCJ?.deliveryEnabled===true,
      ...checks.summary,
      publisherConfigured:!!config.switchBotCJ?.publisherCompanyId,siteConfigured:!!config.switchBotCJ?.websiteId,
      listings:listings.filter(p=>p.store==='SwitchBot' && p.affiliate===true).length},
    catalog:report.summary?.catalogRecords??null,distinctResearchModels:report.research?.length??0,discovery:state.discoveries?.length??0,reviewQueue:report.queue?.length??0,
    activeListings:listings.length,featured:listings.filter(p=>p.featured).length,activePromotions:listings.filter(p=>p.promotion).length,
    privateMarket:{observedAt:market.observedAt, stores:market.outcomes, variants:market.rows.length,
      available:market.rows.filter(r=>r.available).length, researchShortlist:market.shortlist.map(r=>r.name)},
    lastIssues:report.errors?.length??0};
}

export async function requestStop(project) {
  const {status,stop}=paths(project);
  const watch=await read(status,{});
  if (!watch.running || !watch.id) return {status:'not_running'};
  await atomic(stop,{id:watch.id});
  return {status:'stop_requested',pid:watch.pid};
}

export async function watchCommerce({project,run,offline=false,force=false,pollMs=60000,stopMs=2000}) {
  const {dir,status,stop}=paths(project);
  await mkdir(dir,{recursive:true});
  // A local named pipe owns this worktree only. Windows releases it on process exit.
  const name='flowhome-'+digest(resolve(project).toLowerCase()).slice(0,24);
  const address=process.platform==='win32' ? '\\\\.\\pipe\\'+name : join(dir,name+'.sock');
  const lock=createServer(socket=>socket.destroy());
  const acquired=await new Promise((ok,fail)=>{
    lock.once('error',e=>e.code==='EADDRINUSE'?ok(false):fail(e));
    lock.listen(address,()=>ok(true));
  });
  if (!acquired) return {status:'already_running'};
  const id=randomUUID();
  let stopping=false, first=true, result='starting', next=0;
  const end=()=>{stopping=true;};
  process.once('SIGINT',end); process.once('SIGTERM',end);
  const record=running=>atomic(status,{id,pid:process.pid,running,mode:offline?'offline':'registered_feeds',heartbeat:new Date().toISOString(),result});
  try {
    while (!stopping) {
      if ((await read(stop,{})).id===id) { await unlink(stop); break; }
      if (Date.now()>=next) {
        await record(true);
        try {
          const outcome=await run({project,force:first && force,network:!offline});
          result=outcome.status;
          if (first || result!=='not_due') console.log(JSON.stringify({status:result,at:new Date().toISOString()}));
        } catch { result='failed'; console.error('Local commerce cycle failed. Check configuration and input files.'); }
        first=false;
        await record(true);
        next=Date.now()+pollMs;
      }
      if (!stopping) await new Promise(done=>setTimeout(done,stopMs));
    }
    return {status:'stopped'};
  } finally {
    process.off('SIGINT',end); process.off('SIGTERM',end);
    try { await record(false); } finally { lock.close(); }
  }
}

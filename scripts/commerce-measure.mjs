import {readFile,lstat} from 'node:fs/promises';
import {withReportLock} from './lib/report-lock.mjs';
import {fileURLToPath} from 'node:url';
import {join,resolve,isAbsolute} from 'node:path';
import {loadCommerceConfig} from './lib/commerce-config.mjs';
import {digest,fresh} from './lib/commerce-cycle-core.mjs';
import {writeLocal} from './lib/commerce-atomic.mjs';
import {windowsCJClient,checkProductLinks} from './lib/cj-windows.mjs';
import {reportsClient,activeTerms,readPrices} from './lib/cj-live.mjs';
import {reportingPeriod,measuredWindow,readSales,reconcile,perHundred,gaUsers} from './lib/cj-earnings.mjs';
import {projectCJ,marketCards,readMonitor} from './lib/cj-projection.mjs';
import {reportText} from './lib/cj-report.mjs';
import {journey} from './lib/ga-journey.mjs';

const project=fileURLToPath(new URL('../',import.meta.url));
const dir=join(project,'reports/commerce');
const get=async path=>JSON.parse(await readFile(path,'utf8'));
const attempt=async fn=>{try{return await fn();}catch{return null;}};

async function otherStores(registry,now) {
  // Reuse the existing approved collector. It owns its own directory.
  const {directory}=await get(join(dir,'market-reader.local.json'));
  if(!isAbsolute(directory))return null;
  const path=join(directory,'reports/commerce/state.json');
  const stat=await lstat(path);
  if(!stat.isFile()||stat.size>30000000)return null;
  const {market}=await get(path);
  if(!market?.checked||market.fingerprint!==digest(registry)||!Array.isArray(market.references)||
    !(Date.parse(market.observedAt)<=+now&&+now-Date.parse(market.observedAt)<86400000))return null;
  return market.references.filter(r=>r.storeId!=='switchbot'&&r.directCheck===true&&fresh(r,now,24));
}

async function refresh(now,force) {
  const last=await readMonitor(project);
  // Buenos Aires 10:35 and 22:35. A login just before a slot must not
  // suppress the scheduled check just after the other catalog collector.
  const slot=t=>Math.floor((t-95*60000)/(12*3600000));
  if(!force&&last?.complete&&last.version===2&&Date.parse(last.observedAt)<=+now&&slot(Date.parse(last.observedAt))===slot(+now)&&
    +now-Date.parse(last.observedAt)<3*3600000)return {status:'recent'};
  const [config,registry,state,profiles]=await Promise.all([loadCommerceConfig(project),get(join(project,'data/commerce-market.json')),
    get(join(dir,'state.json')),get(join(project,'data/market-preview.json'))]);
  const cj=config.switchBotCJ,binding=config.localProductLinks;
  const tracked=registry.stores.find(s=>s.id==='switchbot').tracked;
  const client=await attempt(()=>reportsClient(project,config));
  const account=await attempt(async()=>{
    const read=await windowsCJClient(project,cj);
    const status=(await read(0))?.status;
    if(status!=='joined')return {status:'unconfirmed'};
    const productLinks=await checkProductLinks(read,cj,binding,now);
    return {status,checkedAt:now.toISOString(),productLinks};
  });
  const grant=account?.productLinks?.status==='ready';
  const terms=grant?await attempt(()=>activeTerms(client,tracked,binding,now)):null;
  const feed=grant?await attempt(()=>readPrices(client,cj,tracked,now)):null;
  const other=await attempt(()=>otherStores(registry,now));
  const salesFor=period=>attempt(async()=>reconcile(await readSales(client,period),cj,tracked));
  const period=reportingPeriod(now);
  const measured=p=>measuredWindow(p,process.env.FLOWHOME_GA4_COVERAGE_FROM);
  const coveredRate=(s,v,p)=>measured(p)===p?perHundred(s,v,p):null;
  const window=measured(period);
  let early=null;
  if(window&&window!==period){
    const cohort=await salesFor(window);
    const users=await attempt(()=>gaUsers(window,process.env));
    early={period:window,users:users?.count??null,firmUSD:cohort?.firmUSD??null,per100:perHundred(cohort,users,window)};
  }
  const sales=await salesFor(period);
  const before=now.toISOString().slice(0,19)+'Z';
  const today=before>period.before?await salesFor({since:period.before,before}):null;
  const history=[];
  for(const offset of [28,56,84]) {
    const past=reportingPeriod(now,offset);
    const prior=await salesFor(past);
    const users=await attempt(()=>gaUsers(past,process.env));
    history.push({period:past,sales:prior,visitors:users,per100:coveredRate(prior,users,past)});
  }
  // Never reuse yesterday's count, a sum of daily users, sessions or clicks.
  let visitors=await attempt(()=>gaUsers(period,process.env));
  if(!visitors) {
    const ui=await attempt(()=>get(join(dir,'ga4-observed.local.json')));
    if(ui?.from===period.from&&ui.through===period.through&&ui.host==='flowhome.dev'&&
      ui.zone==='America/Argentina/Buenos_Aires'&&ui.source==='ga4.totalUsers'&&ui.complete===true&&
      Number.isSafeInteger(ui.count)&&ui.count>=0&&Date.parse(ui.checkedAt)>=Date.parse(period.before)&&Date.parse(ui.checkedAt)<=+now)
      visitors={...period,source:ui.source,host:ui.host,zone:ui.zone,count:ui.count,complete:true,manual:true};
  }
  const complete=!!(grant&&terms&&feed&&sales&&today&&history.every(x=>x.sales));
  const data={schema:1,version:2,binding,registry:digest(registry),observedAt:now.toISOString(),validUntil:new Date(+now+86400000).toISOString(),
    complete,account,terms,feed,other};
  const store=await projectCJ(project,data,state,config,registry,profiles,now);
  const estimates=store.report.rows.filter(r=>Number.isFinite(r.grossUSD)).map(r=>({...r,rateBps:r.rateBps??terms?.baseBps}))
    .sort((a,b)=>b.grossUSD-a.grossUSD);
  const catalog={grant,products:store.products.length,out:store.unavailable.length,ranked:estimates.filter(r=>r.salePriority).length,
    others:marketCards(data,state,config,registry,profiles,now)?.length??null,
    feedTotal:feed?.total??null,feedCurrent:feed?.current??null,feedLatest:feed?.latest??null,
    feedUsable:feed?.rows.filter(r=>['IN_STOCK','OUT_OF_STOCK'].includes(r.stock)).length??null};
  const report={generatedAt:now.toISOString(),period,sales,today,visitors,per100:coveredRate(sales,visitors,period),early,history,catalog,estimates,
    journey:await attempt(()=>journey(period,process.env)),
    contract:terms?{days:terms.days,baseBps:terms.baseBps,lists:terms.lists.map(({id,count,bps})=>({id,count,bps}))}:null};
  // One aggregate per moving window. Never append an order, visitor ID or a
  // duplicate money amount when the same window is checked again.
  const ledger=join(dir,'cj-series.local.json');
  const existing=await attempt(()=>get(ledger));
  const windows=new Map((Array.isArray(existing)?existing:[]).map(row=>[row.through,row]));
  for(const entry of [report,...history]){
    if(entry.sales?.status!=='complete')continue;
    const p=entry.period;
    const users=entry.visitors??windows.get(p.through)?.visitors??null;
    windows.set(p.through,{from:p.from,through:p.through,asOf:now.toISOString(),visitors:users,
      firmUSD:entry.sales.firmUSD,pendingUSD:entry.sales.pendingUSD,per100:coveredRate(entry.sales,users,p)});
  }
  await writeLocal(ledger,[...windows.values()].sort((a,b)=>b.through.localeCompare(a.through)).slice(0,180));
  await writeLocal(join(dir,'rendimiento-cj.json'),report);
  await writeLocal(join(dir,'rendimiento-cj.md'),reportText(report));
  await writeLocal(join(dir,'room-sale-report.local.json'),{...store.report,rows:store.report.rows.map(r=>({...r,rateBps:r.rateBps??terms?.baseBps})),
    termsObservedAt:terms?.observedAt??null,reviewUntil:terms?.validUntil??null,storeStatus:store.status,minCommissionUSD:config.minCommissionUSD});
  await writeLocal(join(dir,'cj-monitor.local.json'),{checksum:digest(data),data});
  return {status:complete?'ok':'partial',period,sales:sales?.originals??null,today:today?.originals??null,users:visitors?.count??null,per100:report.per100,catalog};
}
export async function measure(force=false) {
  if(process.env.FLOWHOME_DAILY_KILL_SWITCH==='true')return {status:'disabled'};
  const path=join(dir,'cj-monitor.lock');
  return withReportLock(path,()=>refresh(new Date(),force));
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try{
    const outcome=await measure(process.argv.includes('--force'));
    // Recalculate even on a recent CJ check, since the private inputs may have arrived later.
    if(!['busy','disabled'].includes(outcome.status)){
      const {income}=await import('./commerce-income.mjs');
      outcome.income=await income();
      if(['partial','busy'].includes(outcome.income.status))process.exitCode=2;
    }
    console.log(JSON.stringify(outcome));
    if(['partial','busy'].includes(outcome.status))process.exitCode=2;
  }catch {console.error('FLOWHOME: no se pudo completar el control privado. Revisar configuración y archivos locales.');process.exitCode=1;}
}

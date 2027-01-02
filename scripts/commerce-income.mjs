import {fileURLToPath} from 'node:url';
import {join,resolve} from 'node:path';
import {readFile,readdir,lstat} from 'node:fs/promises';
import {withReportLock} from './lib/report-lock.mjs';
import {writeLocal} from './lib/commerce-atomic.mjs';
import {readProducts} from './lib/content-utils.mjs';
import {publicStore,storeNote,keepFirstMatch} from './lib/amazon-presence.mjs';
import {recordSignals,signalNote} from './lib/commission-signals.mjs';
import {loadCommerceConfig} from './lib/commerce-config.mjs';
import {reportsClient} from './lib/cj-live.mjs';
import {readSales,gaUsers} from './lib/cj-earnings.mjs';
import {periodFor,property,amazonObservation,googleObservation,clickRows,googleClicks,googleDecisions,fitLabels,groupCJ,combine} from './lib/income.mjs';
import {googlePages,pageFlow,pageFlowText,sitePaths,validatePages} from './lib/page-flow.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const dir=join(root,'reports/commerce');
const local=name=>join(dir,name);
const get=async path=>JSON.parse((await readFile(path,'utf8')).replace(/^\uFEFF/,''));
const attempt=async fn=>{try{return await fn();}catch{return null;}};
const publicPaths=async()=>sitePaths(await attempt(()=>readFile(join(root,'dist/sitemap-0.xml'),'utf8'))??'');
const observed=name=>local('income-'+name+'.local.json');
const money=n=>Number.isFinite(n)?'US$ '+n.toLocaleString('es-AR',{minimumFractionDigits:2,maximumFractionDigits:4}):'Sin datos';
const num=n=>n??'Sin datos';
const localTime=value=>new Date(value).toLocaleString('es-AR',{timeZone:'America/Argentina/Buenos_Aires',hourCycle:'h23'});
const msg={antes_de_activacion:'El período precede al primer día completo de GA4, el 21 de diciembre de 2026.',
  sin_ga4:'Falta el total de usuarios de flowhome.dev para estas fechas.',sin_usuarios:'El recuento de GA4 es cero. No se divide por cero.',
  sin_amazon:'Faltan los ingresos verificados de Amazon US para este período.',cj_incompleto:'CJ no confirmó todas las ventas de esta propiedad.',
  amazon_resumen:'Falta conciliar el informe de ganancias por ASIN con los envíos y la comisión neta de la tienda.',
  amazon_ajustes:'Revisar los envíos y los ajustes por ASIN antes de confirmar la primera comisión de Amazon.',
  registro_incompleto:'Revisar el archivo local de primeras señales. El cálculo del período se mantiene independiente.'};

export function markdown(r){
  const a=r.amazon,c=r.cj;
  const state={unknown:'sin cobertura',confirmed:'comisión positiva confirmada',pending:'pendiente de confirmación',none:'sin comisión positiva confirmada',review:'revisar ajustes y envíos',summary:'saldo positivo con envíos, desglose por ASIN pendiente'};
  const lines=['# FLOWHOME · Ingresos de afiliación por 100 visitantes','',
    'Corte del '+r.period.from+' al '+r.period.through+' inclusive. Actualizado el '+localTime(r.asOf)+' en Argentina.','',
    '**Comisiones por 100 usuarios medidos en GA4 · '+money(r.per100)+'**','',
    ...storeNote(r.publicStore),
    '## Objetivo · Primera comisión','',
    '- CJ · '+state[r.milestone.cj]+'. Ventas firmes positivas con referencia de entrada corroborada · '+num(r.milestone.cjWithEntry)+' de '+num(r.milestone.cjConfirmed)+'. Ventas positivas pendientes · '+num(r.milestone.cjPending)+'.',
    '- Amazon US · '+state[r.milestone.amazon]+'. Tienda del corte · '+r.period.amazonTag+'. Alta de flowhomedev-20 el 28/12/2026. La tienda anterior se cerró el 26/12/2026.',
    ...(a?.positiveAsins>0?['- Amazon · '+a.positiveAsins+' ASIN con envíos y comisión positiva en el mismo producto. La cantidad de ASIN no identifica cuántos clientes compraron.']:[]),
    '- La señal corresponde solo a este corte. No prueba la primera fecha histórica ni un depósito bancario.','',
    ...r.issues.map(i=>'- '+msg[i]),'',
    ...signalNote(r.signals,localTime,money),
    '## Importes del corte vigente','',
    '| Fuente | Volumen | Comisiones computadas | Por 100 usuarios |','| --- | ---: | ---: | ---: |',
    '| Amazon EE. UU. | '+num(a?.shipped)+' unidades enviadas | '+money(a?.netUSD)+' | '+money(a?.per100)+' |',
    '| CJ SwitchBot | '+num(c?.originals)+' ventas originales | '+money(c?.firmUSD)+' | '+money(c?.per100)+' |',
    '| Total | '+num(r.users)+' usuarios medidos | '+money(r.netUSD)+' | '+money(r.per100)+' |','',
    'En CJ quedan pendientes '+money(c?.pendingUSD)+'. La suma usa las comisiones de producto de Amazon tras ajustes y las firmes de CJ. Puede cambiar con devoluciones. No acredita cobro ni descuenta costos.','',
    'Las fechas son las informadas por cada plataforma. GA4 y CJ usan Buenos Aires. Amazon presenta días de su propio informe. Pueden existir diferencias en los extremos del período.',''];
  if(a?.allClicks!=null&&a.clicks!==a.allClicks)lines.push('Amazon registra '+a.allClicks+' clics en el resumen de la tienda y '+a.clicks+' con el filtro '+r.period.amazonTag+'. Se mantienen separados.','');
  if(r.previous)lines.push('Último indicador completo disponible · '+money(r.previous.per100)+' por 100 usuarios entre '+r.previous.from+' y '+r.previous.through+'. Se conserva aparte del corte actual.','');
  if(r.positions?.length)lines.push('## Botones con más salidas medidas','',...r.positions.slice(0,10).map(x=>'- '+(x.event==='affiliate_click'?'Amazon':'CJ')+' · '+x.position+' · '+x.clicks+' clics.'),'');
  lines.push(...pageFlowText(r.pageFlow));
  lines.push('## Decisiones de compra observadas','',
    ...(r.decisions?.length?r.decisions.map(row=>'- '+fitLabels[row.decision]+' · '+num(row.count)):
      ['Sin datos verificables de decisiones. Revisar acceso a GA4 y la asignación de fit_decision.']),
    '', 'Son acciones con consentimiento. Una persona puede cambiar su elección. Se cuentan aparte de las salidas y las ventas.','');
  lines.push('## Productos vendidos y señales de interés','',
    'La venta se asigna por ASIN o SKU comprado. Los clics de GA4 corresponden al producto enlazado. Un comprador puede elegir otro.','');
  if(!a?.hasDetail)lines.push('Sin desglose de Amazon conciliado por ASIN.','');
  if(!r.clickDetail)lines.push('Falta el detalle de clics por producto de GA4 para este período.','');
  if(!r.products.length)lines.push('Todavía no hay evidencia para ordenar fichas por ventas observadas.','');
  else lines.push('| Red | Producto | Envíos Amazon o ventas firmes CJ | Clics GA4 | Comisión | Aporte por 100 usuarios del sitio | Decisión |','| --- | --- | ---: | ---: | ---: | ---: | --- |',
    ...r.products.map(x=>'| '+[x.network,x.slug??'Sin asignar',num(x.orders),num(x.clicks),money(x.netUSD),money(x.per100),x.priority].join(' | ')+' |'),'');
  lines.push('Orden orientativo por comisión neta, con preferencia por al menos tres ventas firmes de CJ o tres unidades enviadas en Amazon y saldo positivo. Con 20 clics sin comisión visible conviene revisar el recorrido y la atribución. Son criterios iniciales.','');
  if(r.trial.length)lines.push('## Candidatos para probar en la V9 local','',
    'Estimaciones por una venta elegible según el último control local. Verificar vigencia al usarlas. Se excluyen del cálculo de ingresos.','',
    ...r.trial.map(x=>'- '+x.slug+' · '+money(x.grossUSD)+' estimados por venta. Corte válido hasta '+localTime(x.validUntil)+' de Argentina.'),'');
  return lines.join('\n')+'\n';
}

async function catalog() {
  const folder=join(root,'src/content/products');
  const asins=new Map();
  for(const name of await readdir(folder)){
    if(!name.endsWith('.yaml'))continue;
    const body=await readFile(join(folder,name),'utf8');
    const slug=body.match(/^slug:\s*["']?([a-z0-9-]+)["']?\s*$/m)?.[1];
    const asin=body.match(/^asin:\s*["']?([A-Z0-9]{10})["']?\s*$/m)?.[1];
    if(asin&&slug)asins.set(asin,asins.has(asin)?null:slug);
  }
  return asins;
}
async function observe(name,period,now) {
  const file=observed(name);
  const info=await lstat(file);
  if(!info.isFile()||info.size>2000000)throw Error('invalid_input');
  const x=await get(file);
  if(name==='amazon')return amazonObservation(x,period,now);
  const valid=googleObservation(x,period,now);
  return {...valid,clicks:await attempt(()=>clickRows(x.clicks)),positions:await attempt(()=>clickRows(x.positions,'position')),
    pages:x.pages?await attempt(async()=>validatePages(x.pages,await publicPaths())):null};
}
async function refresh(now){
  const period=periodFor(now);
  const env={...process.env,FLOWHOME_GA4_PROPERTY_ID:property};
  const ga=await attempt(()=>gaUsers(period,env));
  const ui=await attempt(()=>observe('ga4',period,now));
  const google=ga?{...ga,property,checkedAt:now.toISOString()}:ui;
  const clicks=period.eligible?await attempt(()=>googleClicks(period,env))??ui?.clicks??null:null;
  const positions=period.eligible?await attempt(()=>googleClicks(period,env,fetch,'cta_position'))??ui?.positions??null:null;
  const amazon=await attempt(()=>observe('amazon',period,now));
  const cj=await attempt(async()=>{
    const config=await loadCommerceConfig(root);
    const {stores}=await get(join(root,'data/commerce-market.json'));
    const tracked=stores.find(s=>s.id==='switchbot').tracked;
    const client=await reportsClient(root,config);
    return groupCJ(await readSales(client,period),config.switchBotCJ,tracked);
  });
  const offers=await attempt(()=>get(local('room-sale-report.local.json')));
  const tests=offers?.storeStatus==='ready'&&Date.parse(offers.generatedAt)<=+now&&+now-Date.parse(offers.generatedAt)<86400000&&
    Date.parse(offers.reviewUntil)>+now?offers.rows:[];
  const r=combine({now,period,google,amazon,cj,clicks,positions,asins:await catalog(),tests});
  if(period.eligible){
    const data=await attempt(async()=>googlePages(period,env,await publicPaths()))??ui?.pages;
    r.pageFlow=pageFlow(data,clicks,positions);
  }
  r.decisions=google && period.eligible ? await attempt(()=>googleDecisions(period,env))??null : null;
  const ledger=local('income-history.local.json');
  let history=[];
  try{history=await get(ledger);}catch(e){if(e.code!=='ENOENT')throw e;}
  if(!Array.isArray(history))throw Error('invalid_history');
  const latest=history.find(h=>h.period.through<period.through&&Number.isFinite(h.per100));
  if(latest&&r.per100===null)r.previous={from:latest.period.from,through:latest.period.through,per100:latest.per100};
  if(r.netUSD!==null&&r.users!==null){
    const updated=history.filter(h=>h.period.through!==period.through);
    await writeLocal(ledger,[r,...updated].slice(0,180));
  }
  r.signals=await attempt(()=>recordSignals(local('commission-signals.local.json'),r));
  if(r.signals===null)r.issues.push('registro_incompleto');
  // Sample the public HTML independently of the sales ledger and GA4 totals.
  const previous=await attempt(()=>get(local('income.json')));
  const sample=await attempt(()=>publicStore(readProducts(root))) ??
    {expected:'flowhomedev-20',checkedAt:new Date().toISOString(),status:'unverified',observations:[]};
  r.publicStore=keepFirstMatch(sample,previous?.publicStore);
  await writeLocal(local('income.json'),r);
  await writeLocal(local('income.md'),markdown(r));
  return {status:r.issues.length?(r.period.eligible?'partial':'baseline'):'ok',period,issues:r.issues,milestone:r.milestone,users:r.users,publicStore:r.publicStore.status,
    amazonUSD:r.amazon?.netUSD??null,cjUSD:r.cj?.firmUSD??null,netUSD:r.netUSD,per100:r.per100,products:r.products.length};
}

export async function income(){
  if(process.env.FLOWHOME_DAILY_KILL_SWITCH==='true')return {status:'disabled'};
  const path=local('income.lock');
  return withReportLock(path,()=>refresh(new Date()));
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{
    const args=process.argv.slice(2);
    if(args[0]==='--period')console.log(JSON.stringify(periodFor(new Date())));
    else if(args[0]==='--check-public-store' && args.length===1){
      const sample=process.env.FLOWHOME_DAILY_KILL_SWITCH==='true'?{status:'disabled'}:await publicStore(readProducts(root));
      console.log(JSON.stringify(sample));
      if(sample.status!=='current')process.exitCode=2;
    }
    else if(args[0]==='--observe'&&['amazon','ga4'].includes(args[1])){
      const now=new Date(),period=periodFor(now);
      let input='';
      for await(const chunk of process.stdin.setEncoding('utf8')){input+=chunk;if(input.length>2000000)throw Error('invalid');}
      const data={...JSON.parse(input.replace(/^\uFEFF/,'')),checkedAt:now.toISOString()};
      const valid=args[1]==='amazon'?amazonObservation(data,period,now):
        {...googleObservation(data,period,now),clicks:data.clicks==null?null:clickRows(data.clicks),
          positions:data.positions==null?null:clickRows(data.positions,'position'),
          pages:data.pages==null?null:validatePages(data.pages,await publicPaths())};
      if(valid.pages&&!pageFlow(valid.pages,valid.clicks,valid.positions))throw Error('inconsistent_page_totals');
      await writeLocal(observed(args[1]),valid);
      console.log(JSON.stringify({status:'observed',source:valid.source,from:valid.from,through:valid.through}));
    }else if(!args.length){
      const result=await income();
      console.log(JSON.stringify(result));
      if(['partial','busy'].includes(result.status))process.exitCode=2;
    }else throw Error('invalid_arguments');
  }catch{console.error('No se pudo validar el corte privado. Revisar fechas, origen, importes y bloqueo de ejecución.');process.exitCode=1;}
}

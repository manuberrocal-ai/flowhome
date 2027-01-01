import {readFile,mkdir} from 'node:fs/promises';
import {homedir} from 'node:os';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readProducts} from '../lib/content-utils.mjs';
import {writeLocal} from '../lib/commerce-atomic.mjs';
import {selectUS} from './us-selection.mjs';
import {researchFeeds,feeds} from './us-feeds.mjs';

const root=fileURLToPath(new URL('../../',import.meta.url));
async function optional(path){
  try{return JSON.parse(await readFile(path,'utf8'));}
  catch(e){if(e.code==='ENOENT')return null;throw Error('invalid_scout_input',{cause:e});}
}
const esc=x=>String(x??'—').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
const dollars=x=>Number.isFinite(x)?'$'+x.toFixed(2):'—';
const label={proven:'Rentabilidad verificada',measured:'Comisión observada',trial:'Prueba comercial',explore:'Exploración editorial',monitor:'En espera'};
const reasons={identity_or_offer:'Revisar identidad u oferta',out_of_stock:'Sin disponibilidad verificada',below_commission_floor:'Comisión baja',weak_return:'Rendimiento bajo',insufficient_evidence:'Faltan señales',earnings_unverified:'Rentabilidad desconocida'};
export function board(r){
  const link=x=>'<a href="https://flowhome.dev/product/'+esc(x.slug)+'/">'+esc(x.name)+'</a>';
  return '<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'+
    '<title>FLOWHOME · Selección diaria</title><style>body{color:#112e49;background:#f4f8f9;font:16px/1.55 system-ui;margin:auto;max-width:1020px;padding:2vw}header{padding:24px;background:#0c304c;color:white;border-radius:14px;border-bottom:5px solid #22cbb1}h1,h2{line-height:1.15}h2{margin-top:32px}a{color:#006960;font-weight:600}section{background:white;padding:12px;border-radius:12px;overflow:auto}table{width:100%;border-collapse:collapse;text-align:left;min-width:640px}td,th{padding:10px;border-bottom:1px solid #d9e4ec;vertical-align:top}th{background:#def3f0}small{display:block}summary{cursor:pointer;font-weight:bold;padding:12px 0}em{color:#085565}</style>'+
    '<header>FLOWHOME · EE. UU. · '+esc(new Date(r.asOf).toLocaleString('es-AR',{timeZone:'America/Argentina/Buenos_Aires'}))+' ART<h1>Selección diaria de productos</h1>'+
    r.ranked.length+' fichas · '+r.research.length+' candidatos para revisar · '+r.picks.length+' selecciones internas</header>'+
    '<h2>Qué probar</h2><section>'+(r.picks.map(p=>'<p>'+link(p)+' · '+label[p.stage]+' · '+p.score+' puntos<small>Vence '+esc(p.expiresAt)+'</small></p>').join('')||'Sin productos que superen los controles de hoy.')+
    '<p>Último día de búsqueda importado · '+esc(r.searchThrough)+' · registro de ingresos · '+esc(r.incomeAt)+'</p><p>La exploración usa indicios de búsqueda y referencias privadas de otras tiendas. No confirma stock de Amazon ni comisiones. Los importes en USD pertenecen solo a este informe.</p></section>'+
    '<h2>Altas comerciales en evaluación</h2><section>'+(r.admissions.map(x=>'<p>'+esc(x.brand)+' '+esc(x.model)+' · '+label[x.stage]+' · '+dollars(x.grossUSD)+' por venta</p>').join('')||'Ningún modelo nuevo con oferta autorizada, comisión y demanda suficientes.')+'</section>'+
    '<h2>Primer modelo a revisar por categoría</h2><section><p>Borradores internos con referencia de EE. UU. Se ordenan por indicios de interés, evidencia y fecha. Falta confirmar variante, vendedor, enlace, comisión y uso antes de publicarlos.</p><ul>'+
    r.drafts.map(d=>'<li>'+esc(d.category)+' · '+esc(d.brand)+' '+esc(d.model)+(d.spike?' · interés puntual':'')+'</li>').join('')+'</ul></section>'+
    '<h2>Rendimiento y oportunidades</h2><p>Demanda 30 · comisión 25 · crecimiento 20 · oportunidad SEO 15 · disponibilidad y evidencia 10. La cobertura indica qué peso se pudo evaluar. Los datos ausentes no suman puntos.</p>'+
    '<section><table><thead><tr><th>Producto</th><th>Decisión</th><th>Puntos / cobertura</th><th>Comisión estimada por venta</th><th>Comisión o neto por 100 clics</th></tr></thead><tbody>'+
    r.ranked.map(x=>'<tr><td>'+link(x)+'<small>Impresiones de búsqueda '+esc(x.search?.impressions)+'</small></td><td>'+label[x.stage]+'<small>'+x.reasons.map(k=>reasons[k]).join(', ')+'</small></td><td>'+esc(x.score)+' / '+x.coverage+'<small>'+x.components.map(c=>esc(c.name)+' '+Math.round(c.value*c.weight*100)/100).join(' · ')+'</small></td><td>'+dollars(x.grossUSD)+'</td><td>'+dollars(x.yieldPer100)+'<small>'+(x.stage==='proven'?'Neto con costes':x.stage==='measured'?'Comisiones antes de gastos':'')+'</small></td></tr>').join('')+
    '</tbody></table></section><h2>Investigación de modelos</h2><p>Una certificación no prueba ventas, presencia en tiendas ni compatibilidad con una variante concreta. Revisar mercado, identidad, enlace, comisión y uso antes de ofrecer un modelo nuevo.</p>'+
    r.sources.map(s=>'<p>'+esc(s.id)+' · '+esc(s.status)+' · '+s.count+'</p>').join('')+
    [...new Set(r.research.map(x=>x.category))].sort().map(k=>{
      const items=r.research.filter(x=>x.category===k);
      return '<details><summary>'+esc(k)+' · '+items.length+'</summary><section><table><tr><th>Marca y modelo</th><th>Región</th><th>Señales</th></tr>'+
        items.map(x=>'<tr><td>'+esc(x.brand)+' '+esc(x.model)+(r.added.includes(x.key)?' · nuevo':'')+'</td><td>'+esc(x.region)+'</td><td>'+esc(x.sources.join(', '))+(x.spike?' · interés puntual en EE. UU.':'')+(x.ambiguous?' · revisar coincidencia':'')+'</td></tr>').join('')+'</table></section></details>';
    }).join('')+'<p>Referencias · '+feeds.map(f=>'<a href="'+esc(f.url)+'">'+esc(f.id)+'</a>').join(' · ')+'</p></html>';
}
export async function runScout({project=root,now=new Date(),report,state,products,config,extra,network=true,income,search}={}){
  const dir=join(project,'reports/commerce');
  await mkdir(dir,{recursive:true});
  const evidence=extra??(network?await researchFeeds(now):{rows:[],sources:[]});
  const base=report??await optional(join(dir,'report.json'))??{};
  const history=state??await optional(join(dir,'state.json'))??{};
  const inputs=search??await optional(join(dir,'us-search.local.json'));
  const binding=await optional(join(dir,'scout-sources.local.json'));
  // Only another explicitly paired local FLOWHOME worktree may provide the aggregate report.
  const peer=binding?.incomeWorktree;
  const ref=process.platform==='win32' && typeof peer==='string' && /^flowhome-[a-z0-9-]{1,48}$/.test(peer)
    ? join(homedir(),'.codex','worktrees',peer,'flowhome','reports','commerce','income.json'):join(dir,'income.json');
  const financial=income??await optional(ref);
  const settings=config??await optional(join(project,'data/commerce-cycle.json'));
  const data=selectUS({now,products:products??readProducts(project),report:base,discoveries:history.discoveries??[],
    extra:evidence.rows,search:inputs,income:financial,config:settings});
  const sources=[...evidence.sources.map(s=>({...s,observedAt:now.toISOString()})),...(base.outcomes??[]).filter(x=>['google-trends-us','aqara-us-news'].includes(x.source))
    .map(x=>({id:x.source,count:x.rows??0,status:x.status,observedAt:base.generatedAt}))];
  const previous=await optional(join(dir,'opportunities.json')).catch(()=>null);
  const prior=previous?.asOf?.slice(0,10)===data.asOf.slice(0,10)?previous?.baseline:
    previous?.version===1&&Array.isArray(previous.research)?{asOf:previous.asOf,ids:previous.research.map(x=>x.key)}:null;
  const keys=new Set(prior?.ids??[]);
  const added=prior?data.research.filter(x=>!keys.has(x.key)).map(x=>x.key):[];
  const result={...data,baseline:prior??null,added,sources,from:base.generatedAt??null,searchThrough:inputs?.current?.through??null,incomeAt:financial?.asOf??null};
  const destination=network?dir:join(dir,'offline');
  await mkdir(destination,{recursive:true});
  await writeLocal(join(destination,'opportunities.html'),board(result));
  await writeLocal(join(destination,'opportunities.json'),result);
  await writeLocal(join(destination,'trial-picks.json'),result.public);
  return {research:data.research.length,categories:new Set(data.research.map(x=>x.category)).size,
    partial:evidence.sources.some(s=>s.status==='unavailable'),picks:data.picks.length,admissions:data.admissions.length};
}
if (process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  if(process.env.FLOWHOME_DAILY_KILL_SWITCH==='true')console.log('disabled');
  else try{console.log(await runScout({network:!process.argv.includes('--offline')}));}
  catch{console.error('Unable to update US opportunities. No site changes.');process.exitCode=1;}
}

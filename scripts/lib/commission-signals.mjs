import {lstat,readFile} from 'node:fs/promises';
import {writeLocal} from './commerce-atomic.mjs';
import {periodFor} from './income.mjs';

const labels={
  cj_pending:'CJ · primera señal pendiente',
  cj_firm:'CJ · primera señal firme',
  amazon_firm:'Amazon US · primer saldo positivo con envíos en el resumen',
  amazon_matched:'Amazon US · primera coincidencia por ASIN'
};
const key=row=>row.kind+'/'+(row.tag??'');
const requireValid=ok=>{if(!ok)throw Error('invalid_commission_signals');};
const fields=['kind','observedAt','from','through','count','windowUSD','tag','withEntry'];

// The first observation survives a rolling period or a later correction. It must never
// carry through to the live balance, imply a payout or join individual transactions.
function validate(rows,now){
  requireValid(Array.isArray(rows)&&new Set(rows.map(key)).size===rows.length);
  for(const row of rows){
    requireValid(Object.keys(row).length===fields.length&&fields.every(f=>Object.hasOwn(row,f)));
    requireValid(Object.hasOwn(labels,row.kind)&&typeof row.kind==='string'&&Number.isSafeInteger(row.count)&&row.count>0&&
      Number.isFinite(row.windowUSD)&&typeof row.observedAt==='string'&&Date.parse(row.observedAt)<=Date.parse(now)&&
      new Date(row.observedAt).toISOString()===row.observedAt);
    const period=periodFor(new Date(row.observedAt));
    requireValid(period.eligible&&row.from===period.from&&row.through===period.through);
    requireValid(row.kind.startsWith('amazon_')?row.tag===period.amazonTag&&row.windowUSD>0:row.tag===null);
    if(row.kind==='amazon_matched'){
      const summary=rows.find(x=>x.kind==='amazon_firm'&&x.tag===row.tag);
      requireValid(summary&&Date.parse(summary.observedAt)<=Date.parse(row.observedAt));
    }
    requireValid(row.kind==='cj_firm'?Number.isSafeInteger(row.withEntry)&&row.withEntry>=0&&row.withEntry<=row.count:row.withEntry===null);
  }
}

// The only source for new records is the reconciled closed-period report.
export function firstSignals(history,report){
  const {asOf,period,milestone:m,cj,amazon}=report;
  validate(history,asOf);
  const rows=history.slice();
  function add(kind,count,windowUSD,tag=null,withEntry=null){
    const row={kind,observedAt:asOf,from:period.from,through:period.through,count,windowUSD,tag,withEntry};
    if(!rows.some(x=>key(x)===key(row)))rows.push(row);
  }
  if(period.eligible){
    if(cj&&['pending','confirmed'].includes(m.cj)&&m.cjPending>0)add('cj_pending',m.cjPending,cj.pendingUSD);
    if(cj&&m.cj==='confirmed'&&m.cjConfirmed>0)add('cj_firm',m.cjConfirmed,cj.firmUSD,null,m.cjWithEntry);
    if(amazon&&['summary','confirmed'].includes(m.amazon)&&amazon.shipped>0&&amazon.netUSD>0){
      add('amazon_firm',amazon.shipped,amazon.netUSD,period.amazonTag);
      if(m.amazon==='confirmed'){
        requireValid(amazon.hasDetail===true&&Number.isSafeInteger(amazon.positiveAsins)&&
          amazon.positiveAsins>0&&amazon.positiveAsins<=amazon.shipped);
        add('amazon_matched',amazon.positiveAsins,amazon.netUSD,period.amazonTag);
      }
    }
  }
  validate(rows,asOf);
  return rows;
}

// Called under the same lock as the income ledger. Never replace an unreadable journal.
export async function recordSignals(path,report){
  let previous=[];
  try{
    const info=await lstat(path);
    requireValid(info.isFile()&&info.size<=32768);
    previous=JSON.parse((await readFile(path,'utf8')).replace(/^\uFEFF/,''));
  }catch(e){if(e.code!=='ENOENT')throw e;}
  const rows=firstSignals(previous,report);
  if(rows.length!==previous.length)await writeLocal(path,rows);
  return rows;
}

export function signalNote(rows,localTime,money){
  if(rows===undefined)return [];
  const title=['## Primeras señales observadas',''];
  if(rows===null)return [...title,'No se pudo comprobar o actualizar el registro local. Revisar el archivo antes de sacar conclusiones.',''];
  if(!rows.length)return [...title,'Todavía no hay señales guardadas de los cortes consultados. Una fuente sin cobertura puede tener movimientos.',''];
  return [...title,...rows.map(row=>'- '+labels[row.kind]+(row.tag?' · '+row.tag:'')+' · observada el '+localTime(row.observedAt)+
    ' en Argentina. Del '+row.from+' al '+row.through+' · '+row.count+
    (row.kind==='amazon_matched'?' ASIN con envíos y comisión positiva':row.tag?' unidades enviadas':' ventas positivas')+
    (row.withEntry===null?'':' ('+row.withEntry+' con entrada corroborada)')+
    (row.tag?' · saldo neto de la tienda en ese corte ':' · saldo del período en esa categoría ')+money(row.windowUSD)+'.'),
  '','Cada importe corresponde a un corte completo. El resumen y el detalle de Amazon pueden reflejar la misma venta. No sumar las señales. Revisar ajustes y devoluciones en la red antes de confirmar una venta o un cobro.',''];
}

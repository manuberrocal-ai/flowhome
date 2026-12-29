import {ANALYTICS_EVENT_FIELDS} from '../../src/lib/analytics-fields.js';

// Rental and product guides can lead straight to the retailer. A room plan is optional.
const paths = {
  direct:['page_view','cj_click'],
  studio:['page_view','setup_start','setup_review','cj_click'],
};
const events = Object.keys(ANALYTICS_EVENT_FIELDS);
const ensure=ok=>{if(!ok)throw Error('unverified_ga4_report');};
function count(v){
  ensure(typeof v==='string'&&/^\d+$/.test(v)&&Number.isSafeInteger(Number(v)));
  return Number(v);
}
async function report(period,env,request,method,body) {
  const id=env.FLOWHOME_GA4_PROPERTY_ID, token=env.FLOWHOME_GA4_ACCESS_TOKEN;
  ensure(/^[1-9]\d{0,19}$/.test(id)&&token);
  const filter={filter:{fieldName:'hostName',stringFilter:{matchType:'EXACT',value:'flowhome.dev'}}};
  const isFunnel=method==='runFunnelReport';
  const response=await request('https://analyticsdata.googleapis.com/'+(isFunnel?'v1alpha':'v1beta')+'/properties/'+id+':'+method,{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),
    headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:JSON.stringify({...body,dateRanges:[{startDate:period.from,endDate:period.through}],
      dimensionFilter:isFunnel?filter:{andGroup:{expressions:[filter,{filter:{fieldName:'eventName',inListFilter:{values:events,caseSensitive:true}}}]}}}),
  });
  ensure(response.ok);
  const data=await response.json();
  const meta=data.metadata;
  ensure(!meta?.subjectToThresholding&&!meta?.dataLossFromOtherRow&&!meta?.samplingMetadatas?.length);
  return data;
}
async function activity(period,env,request) {
  const data=await report(period,env,request,'runReport',{dimensions:[{name:'eventName'}],metrics:[{name:'totalUsers'},{name:'eventCount'}]});
  ensure(['America/Argentina/Buenos_Aires','America/Buenos_Aires'].includes(data.metadata?.timeZone)&&
    data.dimensionHeaders?.map(h=>h.name).join()==='eventName'&&data.metricHeaders?.map(h=>h.name).join()==='totalUsers,eventCount'&&
    Array.isArray(data.rows)&&data.rows.length>0&&data.rowCount===data.rows.length);
  const byEvent={};
  for(const row of data.rows){
    const name=row.dimensionValues[0].value;
    ensure(events.includes(name)&&!(name in byEvent));
    byEvent[name]={users:count(row.metricValues[0].value),events:count(row.metricValues[1].value)};
  }
  return byEvent;
}
async function ordered(period,env,request,names) {
  const data=await report(period,env,request,'runFunnelReport',{funnel:{isOpenFunnel:false,
    steps:names.map(name=>({name,filterExpression:{funnelEventFilter:{eventName:name}}}))}});
  const table=data.funnelTable;
  ensure(table?.dimensionHeaders?.map(h=>h.name).join()==='funnelStepName'&&
    table?.rows?.length===names.length&&!table.metadata?.samplingMetadatas?.length&&!table.metadata?.subjectToThresholding);
  const col=table.metricHeaders.findIndex(h=>h.name==='activeUsers');
  ensure(col>=0);
  const result={};
  for(const row of table.rows) {
    const label=row.dimensionValues[0].value;
    const name=names.find((n,i)=>label===n||label===(i+1)+'. '+n);
    ensure(name&&!(name in result));
    result[name]=count(row.metricValues[col].value);
  }
  ensure(names.every((name,i)=>!i||result[name]<=result[names[i-1]]));
  return result;
}
export async function journey(period,env,request=fetch) {
  if(!env.FLOWHOME_GA4_ACCESS_TOKEN||!env.FLOWHOME_GA4_PROPERTY_ID)return null;
  const byEvent=await activity(period,env,request);
  const sequences={};
  for(const [key,names] of Object.entries(paths)){
    try{sequences[key]=await ordered(period,env,request,names);}catch{sequences[key]=null;}
  }
  return {byEvent,sequences};
}
export function journeyLines(data) {
  const labels={page_view:'Página vista',device_select:'Dispositivo en la escena',quiz_start:'Cuestionario iniciado',
    quiz_complete:'Cuestionario terminado',compare_open:'Comparación',setup_start:'Configurador abierto',
    setup_task_select:'Cambio de tarea',setup_model_select:'Cambio de modelo',setup_fit_confirmed:'Compatibilidad confirmada',
    setup_no_fit:'Sin ajuste compatible',setup_addon_add:'Complemento añadido',setup_addon_remove:'Complemento retirado',
    setup_review:'Revisión del plan',setup_complete:'Ambiente guardado',setup_models_saved:'Modelos guardados',
    list_add:'Producto guardado',cj_click:'Salida por enlace CJ de variante',retailer_click:'Otras salidas a tiendas',affiliate_click:'Salida a Amazon'};
  const stepList=key=>paths[key].map(n=>data?.sequences?.[key]?.[n]??'—').join(' → ');
  return ['## Del ingreso a la salida hacia la tienda','',
    'Usuarios activos que siguieron cada secuencia en orden durante el período. Puede haber otras interacciones entre pasos.',
    '', '- Página → enlace CJ, con o sin configurador · '+stepList('direct'),
    '- Página → configurador → revisión → enlace CJ · '+stepList('studio'),'',
    'Los recorridos pueden superponerse. La tabla cuenta usuarios únicos de cada evento, sin exigir un orden. Un guion indica que falta la fila o la lectura.','','| Acción | Usuarios | Veces |','| --- | ---: | ---: |',
    ...Object.entries(labels).map(([k,label])=>'| '+label+' | '+(data?.byEvent[k]?.users??'—')+' | '+(data?.byEvent[k]?.events??'—')+' |'),
    '','CJ informa las ventas por fecha de contabilización. El enlace identifica la variante de entrada. Una venta puede corresponder a otro artículo o a una visita anterior. No se identifican visitantes individuales.',''];
}

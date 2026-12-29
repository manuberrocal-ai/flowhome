import {ASSOCIATE_TAG} from '../../src/lib/amazon.ts';
import {auditPage,auditQuiz} from '../qa/amazon-build.mjs';
import {scanSourceCtas} from '../maintenance/link-check.mjs';

const retired='flowhome-20';
const pages=['/','/product/meross-smart-garage-door-opener/','/product/amazon-smart-thermostat/','/quiz/'];
const site='https://flowhome.dev';
const byteLimit=2_000_000;

// Only the fixed public pages, never their outgoing links, scripts or images.
async function loadPage(path,fetcher){
  const url=site+path;
  const response=await fetcher(url,{method:'GET',credentials:'omit',redirect:'error',cache:'no-store',
    headers:{accept:'text/html'},signal:AbortSignal.timeout(7000)});
  if(response.status!==200 || response.redirected || (response.url && response.url!==url) ||
    !/^text\/html(?:;|$)/i.test(response.headers.get('content-type')||'') ||
    Number(response.headers.get('content-length'))>byteLimit || !response.body){
    await response.body?.cancel();
    throw Error('response');
  }
  const decoder=new TextDecoder('utf-8',{fatal:true});
  let body='',size=0;
  for await(const block of response.body){
    size+=block.byteLength;
    if(size>byteLimit)throw Error('oversize');
    body+=decoder.decode(block,{stream:true});
  }
  body+=decoder.decode();
  // Astro can append a page module after BaseLayout's closing HTML tag.
  if(!/<\/html>\s*(?:<script type="module" src="\/_astro\/[\w.-]+\.js"><\/script>\s*)*$/i.test(body))throw Error('partial');
  return body;
}

function inspect(html,path,catalog){
  const keys=new Set();
  function count(href){
    let tag=null;
    try{tag=new URL(href).searchParams.get('tag')}catch{ /* missing or malformed destination */ }
    keys.add(tag===ASSOCIATE_TAG?'current':tag===retired?'retired':'other');
  }
  const buttons=scanSourceCtas(html,path).filter(c=>c.amazonCta);
  for(const button of buttons)count(button.href);
  const isQuiz=path==='/quiz/';
  let models=0;
  if(isQuiz){
    const scripts=[...html.matchAll(/<script\b[^>]*\bid="quiz-catalog"[^>]*>([\s\S]*?)<\/script>/gi)];
    if(scripts.length!==1)throw Error('quiz');
    const rows=JSON.parse(scripts[0][1]);
    if(!Array.isArray(rows)||!rows.length)throw Error('quiz');
    models=rows.length;
    for(const p of rows){
      count(p.amazonUrl);
      count(p.affiliateUrl);
    }
  }
  const row={path,buttons:buttons.length,models};
  if(!keys.size)return {...row,status:'unverified'};
  if(html.includes(retired))keys.add('retired');
  if(html.includes(ASSOCIATE_TAG))keys.add('current');
  if(keys.has('current') && keys.has('retired'))return {...row,status:'mixed'};
  if(keys.has('other'))return {...row,status:'mismatch'};
  if(keys.has('retired'))return {...row,status:'retired'};
  // A matching ID alone is insufficient. Reuse the build contract on actual HTML.
  try{
    const result=auditPage(html,path,catalog);
    if(!isQuiz && !result.buttons)throw Error('empty');
    if(isQuiz)auditQuiz(html,catalog);
    const profile=path.match(/^\/product\/([^/]+)\/$/)?.[1];
    if(profile && !result.seen.has(profile))throw Error('model');
    return {...row,status:'current'};
  }catch{return {...row,status:'mismatch'}}
}

export async function publicStore(products,fetcher=fetch){
  const active=products.filter(p=>p.catalogActive===true);
  const catalog=new Map(active.map(p=>[p.slug,p.asin]));
  if(!catalog.size || catalog.size!==active.length || active.some(p=>!p.slug||!/^[A-Z0-9]{10}$/.test(p.asin)))throw Error('invalid_catalog');
  const observations=await Promise.all(pages.map(async path=>{
    try{return inspect(await loadPage(path,fetcher),path,catalog)}
    catch{return {path,status:'unverified',buttons:null,models:null}}
  }));
  const states=new Set(observations.map(row=>row.status));
  const status=states.has('mixed') || (states.has('retired')&&states.has('current'))?'mixed':
    states.has('mismatch')?'mismatch':states.has('unverified')?'unverified':observations[0].status;
  return {checkedAt:new Date().toISOString(),expected:ASSOCIATE_TAG,status,observations};
}

const labels={
  current:'ID nuevo y destinos verificados en la muestra',
  retired:'Sigue el ID anterior',
  mixed:'Conviven el ID nuevo y el anterior',
  mismatch:'Revisar destino, modelo o etiqueta',
  unverified:'Comprobación incompleta'
};

// Keep the first observation distinct from a release date and from closed sales periods.
export function keepFirstMatch(sample,previous){
  const first=previous?.firstMatch;
  const trusted=previous?.expected===sample.expected && typeof first==='string' &&
    Number.isFinite(Date.parse(first)) && new Date(first).toISOString()===first &&
    Date.parse(first)<=Date.parse(sample.checkedAt);
  return {...sample,firstMatch:trusted?first:sample.status==='current'?sample.checkedAt:null};
}

export function storeNote(sample){
  const observations=sample?.observations??[];
  const result=sample?.status??'unverified';
  const action=result==='current'?'Corroborar las ventas en el informe de Amazon.':
    sample?.firstMatch && result==='retired'?'Volvió a aparecer el ID anterior. Revisar la versión publicada y la caché.':
    result==='retired'?'Mantener el cambio junto al rediseño. Estos enlaces no usan la nueva inscripción.':
    'Revisar las rutas indicadas antes de evaluar la conversión.';
  return ['## Amazon US en la web pública','',
    '**'+labels[result]+'** · ID previsto '+ASSOCIATE_TAG+'. '+action,'',
    ...(sample?.firstMatch?['Primera coincidencia completa observada en estas rutas · '+sample.firstMatch+'.','']:[]),
    ...observations.map(o=>'- ['+o.path+']('+site+o.path+') · '+labels[o.status]+
      (o.buttons===null?'':o.models?' · '+o.models+' productos del cuestionario.':' · '+o.buttons+' botones.')),
    '',(sample?.checkedAt?'Lectura del '+sample.checkedAt+'. ':'')+
    'Muestra actual del HTML de FLOWHOME. La fecha de alta y la fecha de publicación pueden diferir. Los enlaces no acreditan ventas ni demuestran qué versión vio cada visitante del período.',''];
}

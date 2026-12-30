import { homeNeeds, powerChoices, readNeed, readPower, writeNeed } from './catalog-needs.ts';
import {budgetIntent,itemCap} from './buyer-budget.ts';

// Scoped to this tab. Never use a stored URL, product price or stock flag as an offer.
// Product IDs below are only artwork hints. Returning to the catalog always recalculates matches.
const key='flowhome:catalog-return:v1';
const ttl=60*60*1000;
const systems={alexa:'Alexa',google:'Google Assistant',apple:'Apple Home',smartthings:'SmartThings'};
const setups={'plug-and-play':'Power & app only','light-setup':'Guided setup',advanced:'Wiring checks'};
const tasks={blinds:'Blinds',lamp:'Lamp',cleaning:'Floors',living:'Living room',entry:'Entry',energy:'Heating & cooling',rental:'Rental'};
const code=(value:unknown):value is string=>typeof value==='string' && /^[a-z0-9][a-z0-9-]{0,85}$/.test(value);
type Input={category?:string;installation?:string;task?:string;system?:string;limit?:string;stock?:boolean;query?:string};
type Entry={need:string;power:string;filters:Input;models:string[];count:number;time:number;shown:number};
function normalize(need:string,power:string,filters:Input,models:string[],time:number,shown:number):Entry{
  const params=new URLSearchParams({need,power});
  const allowed=(value:string|undefined,map:object)=>value && Object.hasOwn(map,value)?value:'';
  const f:Input={
    category:code(filters.category)?filters.category:'',
    installation:allowed(filters.installation,setups),
    task:allowed(filters.task,tasks), system:allowed(filters.system,systems),
    limit:itemCap(filters.limit)?String(itemCap(filters.limit)):'',
    stock:filters.stock===true,
    // Bounded, local history only. Exclude URLs, contact info and pasted identifiers.
    query:typeof filters.query==='string' && /^[\p{L}\p{N} .&'’+?/-]{1,120}$/u.test(filters.query) &&
      !/\d{7}|www\.|\.com\b/i.test(filters.query) ? filters.query.trim() : ''
  };
  const ids=[...new Set(models.filter(code))].slice(0,100);
  return {need:readNeed(params)?.key||'',power:readPower(params)||'',filters:f,models:ids,count:ids.length,time,
    shown:Number.isSafeInteger(shown)?Math.min(102,Math.max(6,shown)):6};
}
export function forgetCatalog(){try{sessionStorage.removeItem(key)}catch{/* Storage is optional. */}}
export function saveCatalog(need='',power='',filters:Input={},models:string[]=[],shown=6){
  const {query,limit}=budgetIntent(filters.query??'',filters.limit);
  const data=normalize(need,power,{...filters,query,limit},models,Date.now(),shown);
  // Discard private free text without losing the independently chosen filters.
  if(query && !data.filters.query){data.models=[];data.count=0;}
  if(!data.need && !Object.values(data.filters).some(Boolean)){
    forgetCatalog();return;
  }
  // A reload may already be in flight with the original resume URL while the
  // first document updates its history. Repainting the same choices must not
  // invalidate that URL or keep extending the one-hour retention window.
  const previous=readCatalog(data.time);
  if(previous && previous.need===data.need && previous.power===data.power &&
     previous.shown===data.shown && JSON.stringify(previous.filters)===JSON.stringify(data.filters)){
    data.time=previous.time;
  }
  try{sessionStorage.setItem(key,JSON.stringify(data))}catch{/* Private browsing. */}
}
export function readCatalog(now=Date.now()):Entry|undefined{
  try{
    const raw=JSON.parse(sessionStorage.getItem(key)||'null');
    if(!raw || !Number.isFinite(raw.time)||raw.time>now||now-raw.time>=ttl||
      typeof raw.need!=='string'||typeof raw.power!=='string'||!raw.filters||
      !Array.isArray(raw.models)||raw.models.length>100)return;
    const data=normalize(raw.need,raw.power,raw.filters,raw.models,raw.time,raw.shown);
    if(JSON.stringify(data)!==JSON.stringify(raw))return;
    return data;
  }catch{return;}
}
export function catalogUrl(data:Entry){
  const p=new URLSearchParams();
  writeNeed(p,data.need,data.power);
  const f=data.filters;
  for(const [k,v] of Object.entries({category:f.category,setup:f.installation,task:f.task,system:f.system,limit:f.limit,stock:f.stock?'1':''}))
    if(v)p.set(k,v);
  // Never copy the free-text search into the home link, tracking events or a shared comparison.
  if(f.query || data.shown>6)p.set('resume',String(data.time));
  return '/products/?'+p.toString()+'#catalog-results';
}
export function catalogResume(params:URLSearchParams){
  const saved=readCatalog();
  if(!saved || params.get('resume')!==String(saved.time))return;
  const expected=new URL(catalogUrl(saved),'https://flowhome.dev').searchParams;
  for(const k of ['need','power','category','setup','task','system','limit','stock','q'])
    if(params.get(k)!==expected.get(k))return;
  return saved;
}
export function describeCatalog(data:Entry){
  const need=homeNeeds.find(n=>n.key===data.need);
  const power=powerChoices.find(p=>p.key===data.power);
  const f=data.filters;
  const filters=[power?.label,systems[f.system as keyof typeof systems],f.category?.replaceAll('-',' '),
    tasks[f.task as keyof typeof tasks],setups[f.installation as keyof typeof setups],f.limit?'Up to $'+f.limit:'',
    f.stock?'In stock at last check':'',f.query?'“'+f.query+'”':''].filter(Boolean);
  return {title:need?.label??'Your device search',filters,tip:power?.note||need?.tip};
}
export function suggestedRoom(data=readCatalog()){
  if(!data)return;
  const map:Record<string,string>={porch:'camera',floors:'cleaning',lighting:'lighting',blinds:'blinds',entry:'lock'};
  return data.filters.category==='video-doorbell'?'doorbell':map[data.need];
}

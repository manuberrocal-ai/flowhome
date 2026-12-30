// Comparison context contains only a short-lived shortlist of editorial IDs.
// No search string, visitor ID, inventory, flags or commerce links travel here.
import { readNeed, readPower } from './catalog-needs.ts';

const key = 'flowhome:comparison:v1';
const taskKey = 'flowhome:last-task:v1';
export function readTask(now=Date.now()):{need:string;power:string}|undefined{
  try{
    const saved=JSON.parse(sessionStorage.getItem(taskKey)??'null');
    if(!saved || !Number.isFinite(saved.time) || saved.time>now || now-saved.time>3600000)return;
    const params=new URLSearchParams({need:saved.need,power:saved.power});
    const need=readNeed(params)?.key;
    if(need)return {need,power:readPower(params)??''};
  }catch{ /* A new visitor still sees all tasks. */ }
}
export function rememberTask(need='',power=''){
  try{
    const params=new URLSearchParams({need,power});
    if(!readNeed(params))sessionStorage.removeItem(taskKey);
    else sessionStorage.setItem(taskKey,JSON.stringify({need,power:readPower(params)??'',time:Date.now()}));
  }catch{ /* The current URL still records the decision. */ }
}
const valid = (value:unknown): value is string => typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,85}$/.test(value);
export type Shortlist = {first:string;second?:string;ids:string[];diff:boolean};

export function eligibleChoices<T extends {slug:string}>(choices:T[],ids:string[]|null) {
  return ids ? choices.filter(c=>ids.includes(c.slug)) : choices;
}

export function makeShortlist(ids:string[],peers:(slug:string)=>string[],preferred?:string,alternative?:string,diff=true):Shortlist|undefined{
  const pool=[...new Set(ids.filter(valid))].slice(0,32);
  if(!pool.length)return;
  const first=preferred && pool.includes(preferred) ? preferred :
    pool.find(slug=>peers(slug).some(item=>pool.includes(item))) ?? pool[0];
  const choices=peers(first).filter(item=>item!==first && pool.includes(item));
  const second=alternative && choices.includes(alternative) ? alternative : choices[0];
  return {first,second,ids:pool,diff};
}

export function comparisonUrl(list:Shortlist) {
  const params=new URLSearchParams({first:list.first});
  if(list.second)params.set('second',list.second);
  params.set('show',list.diff?'diff':'all');
  params.set('matches',list.ids.join('.'));
  return '/compare/?'+params+'#picker-heading';
}

export function previousComparison(now=Date.now()):Shortlist|undefined {
  try {
    const item=JSON.parse(sessionStorage.getItem(key)??'null');
    if(!item || !Number.isFinite(item.time) || item.time>now || now-item.time>3600000 ||
      typeof item.diff!=='boolean' || !Array.isArray(item.ids) || item.ids.length>32 || !item.ids.every(valid) ||
      !item.ids.includes(item.first) || item.second!==undefined && (!item.ids.includes(item.second) || item.first===item.second))return;
    return {first:item.first,second:item.second,ids:item.ids,diff:item.diff};
  } catch {return;}
}

// A direct URL wins. Only a return from this same selection can reuse the
// session shortlist when the existing product #pair fragment has no scope.
export function pickerScope(params:URLSearchParams,all:Set<string>,prior?:Shortlist) {
  const first=params.get('first') || '';
  if(!all.has(first) || params.get('scope')==='all')return null;
  const ids=params.get('matches');
  if(ids!==null){
    const entries=ids.length>2800?[]:ids.split('.').filter(id=>valid(id)&&all.has(id)).slice(0,32);
    return entries.includes(first)?[...new Set(entries)]:[first];
  }
  if(prior && first===prior.first && (params.get('second')||undefined)===prior.second)
    return prior.ids.filter(id=>all.has(id));
  return null;
}

export function updateComparisonLinks(list=previousComparison(),emptyTarget='') {
  const href=list ? comparisonUrl(list) : emptyTarget || '/compare/';
  for(const link of document.querySelectorAll<HTMLAnchorElement>('.site-header a[data-scope-compare], [data-catalog-compare], [data-search-compare]')){
    if(link.pathname==='/deals/')continue;
    link.href=href;
    if(link.hasAttribute('data-search-compare'))link.hidden=!list?.second;
  }
}

export function activateComparison(list?:Shortlist,emptyTarget=''){
  try {
    if(list)sessionStorage.setItem(key,JSON.stringify({...list,time:Date.now()}));
    else sessionStorage.removeItem(key);
  } catch { /* Shared comparison URLs remain usable with storage disabled. */ }
  updateComparisonLinks(list,emptyTarget);
}

// Quiz preferences travel only in this tab. The saved room's own budget,
// quantities, fit confirmations and shareable URL remain separate.
import {itemCap} from './buyer-budget.ts';
export const systemLabels={any:'Any system',alexa:'Alexa',google:'Google Home',apple:'Apple Home',smartthings:'SmartThings'};
export const effortLabels={'plug-and-play':'Power & app only','light-setup':'Mounting OK',advanced:'Any setup'};
export type Limits={system:keyof typeof systemLabels; cap:number; effort:keyof typeof effortLabels};
const key='flowhome:shopping-limits:v1:';
const ttl=60*60*1000;
const validTarget=(target:unknown):target is string=>typeof target==='string' &&
  (!target || /^#studio(?:-[a-z]+){0,5}$/.test(target) && target.length<=64);
const valid=(x:unknown):x is Limits=>{
  if(!x || typeof x!=='object') return false;
  const obj=x as Record<string,unknown>;
  return typeof obj.system==='string' && Object.hasOwn(systemLabels,obj.system) &&
    typeof obj.effort==='string' && Object.hasOwn(effortLabels,obj.effort) &&
    (obj.cap===0 || typeof obj.cap==='number' && itemCap(obj.cap)===obj.cap);
};
export function limitsFromQuiz(system:string,cap:number|undefined,effort:string) {
  const limits={system:system==='open'?'any':system,cap:cap??0,effort};
  if(!valid(limits) || (limits.system==='any' && !limits.cap && limits.effort==='advanced')) return;
  return limits;
}
export function saveLimits(space:string,value?:Limits,target='',now=Date.now()){
  try {
    if(!value) { sessionStorage.removeItem(key+space); return true; }
    if(!valid(value) || !validTarget(target))return false;
    const {system,cap,effort}=value;
    sessionStorage.setItem(key+space,JSON.stringify({system,cap,effort,target,now}));
    return true;
  } catch { return false; }
}
export function readLimits(space:string,target?:string,now=Date.now()):Limits|undefined{
  const entry=readEntry(space,now);
  if(!entry || (target!==undefined && (!target || target!==entry.target)))return;
  const {system,cap,effort}=entry;
  return {system,cap,effort};
}
export function editLimits(space:string,value?:Limits,now=Date.now()){
  // A profile or saved-list edit must survive an uncached browser Back as well.
  return saveLimits(space,value,readEntry(space,now)?.target??'',now);
}
function readEntry(space:string,now:number): (Limits & {target:string})|undefined{
  try {
    const saved=sessionStorage.getItem(key+space);
    if(!saved)return;
    const data=JSON.parse(saved);
    if(!Number.isSafeInteger(data?.now) || data.now>now || now-data.now>=ttl ||
      !validTarget(data.target) || !valid(data)){
      sessionStorage.removeItem(key+space);
      return;
    }
    const {system,cap,effort}=data;
    return {system,cap,effort,target:(data as Limits & {target:string}).target};
  } catch { return; }
}
export function describeLimits(limits:Limits) {
  return [systemLabels[limits.system],limits.cap?'Up to $'+limits.cap+' per item':'No item limit',effortLabels[limits.effort]].join(' · ');
}

type ModelCheck={systems?:string;effort?:string;price?:number};
export function checkLimits(limits:Limits,models:ModelCheck[]) {
  const problems:string[]=[];
  const system=limits.system;
  if(system!=='any' && models.some(m=>!m.systems?.split(' ').includes(system)))
    problems.push(systemLabels[system]+' support is unverified.');
  if(limits.effort!=='advanced' && models.some(m=>!m.effort || !Object.hasOwn(effortLabels,m.effort)))
    problems.push('Setup requirements are unverified.');
  else if(limits.effort!=='advanced' && models.some(m=>m.effort==='advanced' || (limits.effort==='plug-and-play' && m.effort==='light-setup')))
    problems.push('This takes more setup than you chose.');
  const cap=limits.cap;
  if(cap && models.some(m=>m.price!==undefined && Number.isFinite(m.price) && m.price>cap))
    problems.push('An item exceeds $'+cap+'.');
  const blocked=problems.length>0;
  if(!blocked && cap && models.some(m=>!m.price || !Number.isFinite(m.price) || m.price<=0))
    problems.push('Price unverified. Check each listing against $'+cap+' before buying.');
  return {blocked,message:problems.join(' ')};
}

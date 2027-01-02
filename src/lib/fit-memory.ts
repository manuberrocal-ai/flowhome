import { getCartStore } from './cart-store.js';
import { garage, garagePath, motorAdvice } from './garage-fit.ts';

// No measurements, motor labels or seller URLs are stored. Keep the decision
// separate from cart quantities so restoring a draft never overrides a hold.
export const wandSlug='switchbot-blind-tilt';
const prefix='flowhome:fit:v1:';
const pending=new Map<string,string>();
const valid:Record<string,string[]>={
  [garage.slug]:['direct','accessory','confirmed','unclear'],
  [wandSlug]:['unlisted','invalid'],
};
function keyFor(slug:string){
  return prefix+getCartStore().getNamespace()+':'+slug;
}
export function readFit(slug:string){
  if(!Object.hasOwn(valid,slug))return '';
  const key=keyFor(slug);
  let value=pending.get(key)??'';
  if(!pending.has(key))try{value=localStorage.getItem(key)??'';}catch{ /* private browsing */ }
  return valid[slug].includes(value)?value:'';
}
export function writeFit(slug:string,value:string){
  if(!Object.hasOwn(valid,slug) || (value && !valid[slug].includes(value)))return;
  const key=keyFor(slug);
  if(readFit(slug)===value)return;
  try{
    if(value)localStorage.setItem(key,value);
    else localStorage.removeItem(key);
    pending.delete(key);
  }catch{pending.set(key,value);}
  document.dispatchEvent(new Event('flowhome:fit'));
}
export function fitHold(slug:string){
  const value=readFit(slug);
  if(!value)return;
  if(slug===wandSlug)return {message:'Check the twist wand size before ordering.',action:'Review wand size',path:'/product/'+wandSlug+'/#measure-wand'};
  const advice=motorAdvice(value);
  if(advice?.hold)return {message:advice.title+'.',action:'Finish the motor check',path:garagePath};
}
export function watchFitStorage(){
  window.addEventListener('storage',event=>{
    if(event.key===null || event.key.startsWith(prefix)){
      if(event.key===null)pending.clear();
      else pending.delete(event.key);
      document.dispatchEvent(new Event('flowhome:fit'));
    }
  });
}

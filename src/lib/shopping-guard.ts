import { getCartStore } from './cart-store.js';
import { offerFor, type Offer } from './local-offers.ts';
import { checkLimits, editLimits, readLimits, type Limits } from './shopping-limits.ts';
import { fitHold } from './fit-memory.ts';
import type { Setup } from './setup-plan.ts';

export type ModelContext = { slug: string; systems?: string; effort?: string; brand?: string; model?: string };
type Result = {blocked: boolean; message: string};
const pass: Result = {blocked:false, message:''};

// Project only identity and evidence, never a saved price. A current quote is
// evaluated against its exact model whenever eligibility changes.
let source: HTMLElement | null;
let catalog = new Map<string, ModelContext>();
function models() {
  const node = typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-shopping-evidence]');
  if (node !== source) {
    source = node;
    catalog = new Map();
    try {
      const rows = JSON.parse(node?.dataset.shoppingEvidence ?? '[]');
      for (const [slug, systems, effort, brand, model] of rows)
        catalog.set(slug, {slug, systems, effort, brand, model});
    } catch { catalog.clear(); }
  }
  return catalog;
}

export function checkSelection(limits: Limits | undefined, row: ModelContext, offer?: Offer, now=Date.now()) {
  if (!limits) return pass;
  const price = offer && offer.slug===row.slug && offer.brand && offer.brand===row.brand &&
    offer.model && offer.model===row.model && offer.currency==='USD' && offer.price>0 &&
    Number.isFinite(offer.price) && Date.parse(offer.observedAt)<=now && now<Date.parse(offer.validUntil)
      ? offer.price : undefined;
  return checkLimits(limits, [{systems:row.systems, effort:row.effort, price}]);
}

// The task keeps its system even when there was no quiz or the tab expired.
type TaskItem=Pick<ModelContext,'slug'|'systems'|'effort'> & {price?:number};
type Task=Pick<Setup,'mode'|'system'|'fit'|'control'>;
// The Hub 2 role applies only to this specific Blind Tilt installation.
export function isWandBridge(task:Task,slugs:string[]) {
  return (task.mode==='blinds'||task.mode==='movie') && task.fit==='wand' && task.control==='remote' &&
    slugs.includes('switchbot-blind-tilt') && slugs.includes('switchbot-hub-2');
}
export function checkTask(task:Task,items:TaskItem[],limits?:Limits) {
  for (const item of items) {
    const hold=fitHold(item.slug);
    if(hold)return {blocked:true,message:hold.message};
  }
  const anchor=isWandBridge(task,items.map(item=>item.slug))?items.find(item=>item.slug==='switchbot-blind-tilt'):undefined;
  const linked=items.map(item=>anchor && item.slug==='switchbot-hub-2' ? {...item,systems:anchor.systems}:item);
  const results=[];
  if(limits)results.push(checkLimits(limits,linked));
  if(task.system!=='any' && task.system!==limits?.system)
    results.push(checkLimits({system:task.system,cap:0,effort:'advanced'},linked));
  const blocked=results.some(result=>result.blocked);
  const messages=results.filter(result=>result.blocked===blocked).map(r=>r.message).filter(Boolean);
  return {blocked,message:[...new Set(messages)].join(' ')};
}
export function checkSavedTask(task:Task,slugs:string[],limits?:Limits){
  return checkTask(task,slugs.map(slug=>{
    const model=models().get(slug)??{slug};
    const offer=offerFor(model);
    return {...model,price:offer?.currency==='USD'?offer.price:undefined};
  }),limits);
}

// A profile opened from a task should retain its system. Do not replace a
// stricter tab preference, or copy task totals, room details or quantities.
export function carryTaskSystem(space:string,system:Setup['system']) {
  if(system==='any')return true;
  const active=readLimits(space);
  if(active && active.system!=='any')return active.system===system;
  return editLimits(space,{system,cap:active?.cap??0,effort:active?.effort??'advanced'});
}

export function currentLimits() {
  return readLimits(getCartStore().getNamespace());
}
export function checkModel(slug: string, limits=currentLimits(), wandBridge=false):Result {
  const hold=fitHold(slug);
  if(hold)return {blocked:true,message:hold.message};
  if (!limits) return pass;
  const row = models().get(slug) ?? {slug};
  const item=wandBridge && slug==='switchbot-hub-2' ? {...row,systems:models().get('switchbot-blind-tilt')?.systems}:row;
  return checkSelection(limits, item, offerFor(row));
}

// Revalidate all components. Never prepare a partial Amazon cart if only
// some rows meet the buyer's constraints.
export function canTransferModels(slugs: string[], limits=currentLimits()) {
  return !!slugs.length && slugs.every(slug=>!!slug && !checkModel(slug,limits).blocked);
}

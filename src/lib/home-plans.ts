import { devices, needsFit, planFor, readSetup, type Setup } from './setup-plan.ts';
import { roomRecords,roomsKey } from './room-index.ts';
import { canTransferAmazonAsin, completeAmazonSelection } from './cart-store.js';
import {approvedDestination,isSearchOnly} from './amazon-options.ts';
import { offerFor,storeLinkFor } from './local-offers.ts';
import { switchBotSlug } from './cj-switchbot-link.ts';
import { extrasFor } from './room-choices.ts';

// These are public specifications for exact US variants, never affiliate URLs.
// The offer lookup compares the full title for market-preview rows, but the
// reviewed CJ templates use a separate, shorter model field.
function variant(handle:string,id:number,name:string,model=name) {
  return {slug:switchBotSlug(handle,id),name,model,url:'https://us.switch-bot.com/products/'+handle+'?variant='+id};
}
export const accessories={
  mini:variant('switchbot-hub-mini',43179798102249,'SwitchBot Hub Mini','Hub Mini'),
  roller:variant('switchbot-roller-shade',47713875067113,'SwitchBot Roller Shade','Roller Shade'),
  curtain:variant('switchbot-curtain-3',45390645068009,'SwitchBot Curtain 3','Curtain 3'),
  botVacuum:variant('switchbot-k10-pro-combo',48108354142441,'SwitchBot K10+ Pro Combo','K10+ Pro Combo'),
  botAir:variant('switchbot-air-purifier',48083941163241,'SwitchBot Air Purifier','Air Purifier'),
  botLock:variant('switchbot-lock-pro',47817424175337,'SwitchBot Lock Pro','Lock Pro'),
  botPlug:variant('switchbot-plug-mini',43179762745577,'SwitchBot Plug Mini'),
  keypad:variant('switchbot-keypad-touch',43240396652777,'SwitchBot Keypad'),
  touch:variant('switchbot-keypad-touch',43240396685545,'SwitchBot Keypad Touch'),
  sensor:variant('motion-sensor',43179787124969,'SwitchBot Motion Sensor'),
  contact:variant('contact-sensor',43179785978089,'SwitchBot Contact Sensor'),
  solar:variant('switchbot-solar-panel-3',45399099637993,'SwitchBot Solar Panel 3'),
  meter:variant('switchbot-meter-pro',47703594828009,'SwitchBot Meter Pro'),
  remoteButton:variant('switchbot-remote',43179792564457,'SwitchBot Remote'),
} as const;
export function savedPlans(space:string):Setup[] {
  return roomRecords(space).map(readSetup);
}
export function storeRoom(space:string,state:Setup,remove=false) {
  try {
    const plans=savedPlans(space);
    if(remove && !plans.some(plan=>JSON.stringify(plan)===JSON.stringify(readSetup(state)))) return false;
    const rows=plans.filter(s=>s.room!==state.room);
    if(!remove) rows.push(readSetup(state));
    if(rows.length) localStorage.setItem(roomsKey(space),JSON.stringify(rows));
    else localStorage.removeItem(roomsKey(space));
    return true;
  } catch { return false; }
}
export function units(item:string,state:Setup) {
  const perMotor=item==='solar' && state.fit==='curtain';
  return (perMotor || ['blinds','roller','curtain'].includes(item))?state.windows:1;
}

export function restoreRoom(space:string,plan:Setup) {
  if(savedPlans(space).some(current=>current.room===plan.room)) return false;
  return storeRoom(space,plan);
}

export type PlanModel={name:string;model:string;brand:string;slug:string;asin:string;affiliateUrl:string;thumb:string};

// Rebuild every destination from the active catalog. Never accept store URLs,
// prices, products or quantities supplied directly by a stored plan.
export function shoppingPlan(raw:Setup,models:PlanModel[]) {
  const plan=readSetup(raw);
  const items=needsFit(plan)?[]:planFor(plan).items;
  const optionalItems=new Set(plan.extras);
  const descriptions=extrasFor(plan);
  const lines=items.map(key=>{
    const profile=Object.hasOwn(devices,key)?models.find(p=>p.slug===devices[key as keyof typeof devices]):undefined;
    const model=profile ?? (Object.hasOwn(accessories,key)?{...accessories[key as keyof typeof accessories],brand:'SwitchBot'}:undefined);
    const candidate=model && offerFor(model);
    const offer=candidate?.currency==='USD' && Number.isFinite(candidate.price) && candidate.price>0?candidate:undefined;
    const amazon=profile && canTransferAmazonAsin(profile.asin) &&
      profile.affiliateUrl==='https://www.amazon.com/dp/'+profile.asin+'?tag=flowhomedev-20'?profile:undefined;
    const check=!offer&&model?.brand==='SwitchBot'?storeLinkFor(model.slug):undefined;
    const search=profile && isSearchOnly(profile) && profile.affiliateUrl===approvedDestination(profile) ? profile.affiliateUrl : undefined;
    const destination=offer?.url || check?.url || amazon?.affiliateUrl || search;
    const extra=optionalItems.has(key)?descriptions.find(item=>item.id===key):undefined;
    return {key,model,profile,offer,amazon,destination,count:units(key,plan),optional:!!extra,extra,
      shop:offer?.store || (check?'SwitchBot':amazon||search?'Amazon':'Still to check')};
  });
  const prices=lines.flatMap(row=>Array<number|undefined>(row.count).fill(row.offer?.price));
  // Only one complete all-Amazon selection may transfer. Keep mixed plans
  // grouped by retailer and never drop an accessory or replace a live offer.
  const eligible=lines.flatMap(row=>row.shop==='Amazon' && row.amazon?[{asin:row.amazon.asin,count:row.count}]:[]);
  const cartHref=prices.length>1 && eligible.length===lines.length?
    completeAmazonSelection(eligible):null;
  return {lines,prices,cartHref};
}

export function undoRoomChange(space:string,change:{before:Setup;after:Setup}) {
  const current=savedPlans(space).find(plan=>plan.room===change.after.room);
  if(change.before.room!==change.after.room || JSON.stringify(current)!==JSON.stringify(readSetup(change.after))) return false;
  return storeRoom(space,change.before);
}

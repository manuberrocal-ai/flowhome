import {approvedDestination} from './amazon-options.ts';
import {devices, needsFit, planFor, usesWindow, type Device, type Setup} from './setup-plan.ts';

type Listing = {
  asin?:string; slug?:string; href?:string; systems?:string;
  validBudget:boolean; unavailable:boolean; alternative:boolean;
};

// An incomplete plan must go through setup. Keep multi-line orders and
// windows in the quantity review, and cameras in their recording guide.
export function quickRoom(s:Setup, listing:Listing){
  if(usesWindow(s)||s.mode==='camera'||needsFit(s)||s.extras.length||
    !listing.validBudget||listing.unavailable||listing.alternative)return;
  const items=planFor(s).items;
  if(items.length!==1||!Object.hasOwn(devices,items[0]))return;
  const id=items[0] as Device;
  const {asin,slug,href,systems}=listing;
  if(!asin||!/^B[A-Z0-9]{9}$/.test(asin)||slug!==devices[id]||!href||href!==approvedDestination({asin,slug}))return;
  if(s.system!=='any'&&!systems?.split(' ').includes(s.system))return;
  return id;
}

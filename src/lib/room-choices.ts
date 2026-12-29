import type {PlanItem,Setup} from './setup-plan.ts';
import {cameras,cameraKit,cameraFits} from './camera-kit.ts';

export type Choice={id:PlanItem;label:string;hint:string};
const option=(id:PlanItem,label:string,hint:string):Choice=>({id,label,hint});

// The first item is always the original photo selection unless the shopper
// explicitly picked a different ecosystem. A commercial rank cannot change it.
export function choicesFor(s:Setup):Choice[] {
  switch(s.mode) {
    case 'camera':return [
      option('camera',cameras.camera.power,cameras.camera.model),
      option('tapo',cameras.tapo.power,cameras.tapo.model),
    ];
    case 'voice':
      if(s.system==='apple') return [];
      return [
        ...(s.system==='google'?[]:[
          option('speaker','Music & timers','Echo Dot'),
          option('display','Video & reminders','Echo Show 8'),
        ]),
        ...(s.system==='alexa'?[]:[option('nest','Google display','Nest Hub')]),
      ];
    case 'bedside': return [
      option('hue','Starter kit','Philips Hue'), option('bulb','One lamp','Wyze Bulb Color'),
    ];
    case 'air': return [
      option('purifier','Core 300S','Levoit'), option('botAir','Air Purifier','SwitchBot'),
    ];
    case 'cleaning': return [
      option('vacuum','Mapped floors','Roborock Q5+'), option('robot','Cord avoidance','Roomba j7+'),
      option('botVacuum','Floors & sofas','K10+ Pro Combo'),
    ];
    case 'lock': return [
      option('deadbolt','Replace lock','Yale Assure 2'),option('retrofit','Keep key','August Wi-Fi'),
      option('botLock','Retrofit','SwitchBot Pro'),
    ];
    case 'lighting': return s.lamp==='switch' && s.system!=='apple' ? [
      option('plug','Two outlets','Kasa Mini'),option('botPlug','One outlet','SwitchBot Mini'),
    ] : [];
    default:return [];
  }
}

export function mainChoice(s:Setup) {
  const choices=choicesFor(s);
  return choices.find(o=>o.id===s.pick)?.id??choices[0]?.id;
}

export function checkFor(s:Setup):string {
  switch(s.mode) {
    case 'lock':return mainChoice(s)==='deadbolt'?
      'I checked the door thickness, backset and clearance for this replacement lock.':
      'I checked my existing deadbolt, inside clearance and adapter against this model’s fit guide.';
    case 'doorbell':return 'I verified the transformer and chime requirements for this wired model.';
    case 'air':return 'I checked the room size, intake clearance and replacement filter for this model.';
    case 'bedside':return 'I checked the bulb base, shade clearance and what comes in this pack.';
    case 'cleaning':return 'I checked the dock space, nearby outlet and floor thresholds.';
    case 'lighting':return s.lamp==='switch'?'My lamp turns back on when power returns and meets the plug’s load limit.':'';
    default:return '';
  }
}

export function roomAdvice(s:Setup):{items:PlanItem[];title:string;advice:string}|undefined {
  const id=mainChoice(s);
  switch(s.mode){
    case 'camera': {
      const kit=cameraKit(s);
      return {items:kit.fits?[kit.id]:[],title:kit.title,advice:kit.guidance};
    }
    case 'voice':return id?{items:[id],title:id==='speaker'?'Listen without a screen':'See reminders at a glance',
      advice:id==='speaker'?'Use a speaker for Alexa timers and music. Check your Wi-Fi, account and streaming service.':
        'Leave space for a display near an outlet. Check your preferred apps and privacy settings.'}:
      {items:[],title:'Check your Apple Home setup',advice:'We don’t have a verified Apple Home speaker here. Choose another system only if you want to use it.'};
    case 'air':return {items:[id!],title:'Find space for clean air',
      advice:'Compare the rated area with your room at the same air change rate. Allow for filter replacements.'};
    case 'bedside':return {items:[id!],title:'Set the light by your bed',
      advice:id==='hue'?'Check which bulbs and bridge come in the kit. For one lamp, consider a standalone bulb instead.':
        'Keep the lamp powered. This is a separate Wi-Fi bulb. Check the app and network before buying.'};
    case 'lock':return {items:[id!],title:id==='deadbolt'?'Replace the deadbolt':'Keep your outside key',
      advice:id==='botLock'?'Start with local access. For control away from home, check for a compatible SwitchBot hub in range.':
      'Confirm the exact lock and mounting hardware. Check that the bolt moves freely with the door closed.'};
    case 'doorbell':return {items:['bell'],title:'Can you use a wired bell?',
      advice:'Ring Video Doorbell Wired needs compatible power. Check how you’ll hear the bell indoors and any recording fees.'};
    case 'cleaning':return {items:[id!],title:'What needs cleaning?',
      advice:id==='botVacuum'?'Let the robot handle the floor. Use the cordless stick vacuum on the sofa or stairs. If you already have one, a robot alone may be enough.':
        id==='robot'?'The j7+ can recognize obstacles like charging cords. Clear loose cables first. It can still miss small items.':
        'The Q5+ uses LiDAR to map rooms and returns to a self-emptying dock. Clear cords and toys before a scheduled run.'};
    case 'lighting': if(id==='botPlug')return {items:[id],title:'Keep the lamp you have',
      advice:'This US plug switches power only. It cannot dim a lamp. This is the standard model, without HomeKit.'};
  }
}

// Each accessory has a specific use with this selection. "Separate" means
// independent operation, never an assertion that devices pair with each other.
export type Extra={id:PlanItem;why:string;kind:'Accessory'|'Separate device'};
const extra=(id:PlanItem,why:string,separate=false):Extra=>({id,why,kind:separate?'Separate device':'Accessory'});
const meter=extra('meter','Check room temperature and humidity on a separate display.',true);
const contact=extra('contact','Check whether a door or window is open. Use independently of the main device.',true);
const remote=extra('remoteButton','Use a physical button when your phone is out of reach.');
const motion=extra('sensor','Detect movement inside the entryway. Check hub needs for remote alerts.',true);
const freshAir=extra('botAir','Add separate air filtration. Check floor space, room coverage and filter costs first.',true);
export function extrasFor(s:Setup):Extra[] {
  const id=mainChoice(s);
  switch(s.mode){
    case 'blinds':case 'movie':
      if(s.fit==='wand')return [remote,...(s.control==='remote'?[]:[meter])];
      if(s.fit==='curtain')return [remote,extra('solar','One panel per Curtain 3 motor. Check direct sunlight and mounting space.')];
      if(s.fit==='roller')return [meter];
      return [];
    case 'cleaning':return [freshAir];
    case 'air':return [meter,contact];
    case 'bedside':return [meter,freshAir];
    case 'doorbell':return [contact,motion];
    case 'camera':return cameraFits(s)?[contact,motion]:[];
    case 'lock':
      if(id!=='botLock')return [motion];
      return [
        extra('touch','Add fingerprint entry to Lock Pro. Skip this if your kit already includes a keypad.'),
        ...(s.system==='apple'?[]:[extra('mini','For remote access to Lock Pro. Skip if you have a compatible hub in range.')]),
      ];
    case 'lighting':
      if(id==='botPlug')return [remote];
      return ['any','alexa'].includes(s.system)?[extra('speaker','Add Alexa voice control. Check the skill and account link first.',true)]:[];
    case 'voice':
      if(!id)return [];
      return [
        extra('plug','Switch a lamp by voice. Check that it turns on when power returns.',true),
        ...(id==='nest'?[]:[extra('bulb','For dimming by Alexa with a compatible socket. Use instead of a plug on the same lamp.',true)]),
      ];
  }
}

export function allowedExtras(s:Setup,value:unknown):PlanItem[] {
  if(!Array.isArray(value))return [];
  const ids=extrasFor(s).map(e=>e.id).filter(id=>value.includes(id));
  return s.mode==='voice'?ids.slice(0,1):ids;
}

// Only a current, matched affiliate offer can improve a candidate's priority.
// Prices, title, item count and relative retail cost never stand in for a fee.
type Signal={currency:string;price:number;validUntil:string;affiliate?:boolean;salePriority?:number};
function score(offer:Signal|undefined,now:number) {
  const rank=offer?.salePriority??0;
  return offer?.affiliate===true && offer.currency==='USD' && offer.price>0 && Number.isFinite(offer.price) &&
    Date.parse(offer.validUntil)>now && Number.isSafeInteger(rank) && rank>0?rank:0;
}
export function prioritize<T extends {id:PlanItem}>(entries:T[],resolve:(key:PlanItem)=>Signal|undefined,now=Date.now()) {
  return [...entries].sort((a,b)=>score(resolve(b.id),now)-score(resolve(a.id),now));
}

// Only an uncommitted shopper exploring a new task in the studio gets a
// starting suggestion. Never substitute a model on an offer refresh.
export function startingPick(s:Setup,resolve:(key:PlanItem)=>Signal|undefined,now=Date.now()) {
  if(s.system!=='any'||s.pick||s.checked||s.extras.length||s.ceiling)return null;
  const first=prioritize(choicesFor(s),resolve,now)[0];
  return first && score(resolve(first.id),now)>0?first.id:null;
}

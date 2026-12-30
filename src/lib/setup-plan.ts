import { allowedExtras, choicesFor, checkFor, roomAdvice } from './room-choices.ts';
import { cameras, cameraFits } from './camera-kit.ts';
import { modes,rooms } from './room-index.ts';

export const devices = {
  blinds: 'switchbot-blind-tilt', hub: 'switchbot-hub-2',
  bulb: 'wyze-bulb-color', plug: 'tp-link-kasa-smart-plug-mini',
  vacuum: 'roborock-q5-plus', camera: cameras.camera.slug, tapo: cameras.tapo.slug,
  speaker:'echo-dot-5th-gen', display:'echo-show-8-3rd-gen', nest:'google-nest-hub-2nd-gen',
  hue:'philips-hue-white-color-starter-kit', purifier:'levoit-core-300s-air-purifier',
  deadbolt:'yale-assure-lock-2-wifi', bell:'ring-video-doorbell-wired',
  robot:'irobot-roomba-j7-plus', retrofit:'august-wifi-smart-lock',
} as const;

export type Device = keyof typeof devices;
export type PlanItem = Device | 'mini' | 'roller' | 'curtain' | 'botVacuum' | 'botAir' | 'botLock' | 'botPlug' |
  'keypad' | 'touch' | 'sensor' | 'contact' | 'solar' | 'meter' | 'remoteButton';
export { modes };
export type Mode = typeof modes[number];
export const options = {
  mode: modes,
  fit: ['unknown','wand','other','roller','curtain'],
  control: ['near','mini','remote','owned'],
  room: rooms,
  system: ['any','alexa','google','apple'],
  lamp: ['switch','dim','color'],
  tone: ['amber','blue','rose'],
  storage: ['local','cloud'],
} as const;
export type Setup = { -readonly [K in keyof typeof options]: typeof options[K][number] } &
  { tilt:number; brightness:number; angle:number; cinema:boolean; windows:number; ceiling:number; measured:boolean;
    level:number; pick:PlanItem|null; extras:PlanItem[]; checked:boolean; cardOwned:boolean };

export const sceneRoom:Record<Mode,'living'|'bedroom'|'entry'> = {
  blinds:'bedroom',movie:'bedroom',bedside:'bedroom',air:'bedroom',
  voice:'living',lighting:'living',cleaning:'living',lock:'entry',doorbell:'entry',camera:'entry'
};

// Per-task drafts live in memory during this visit. Retain the chosen system,
// never inherit another task's budget, accessory list or physical fit checks.
export function switchTask(state:Setup,next:Mode,drafts:Map<Mode,Setup>):Setup {
  if(next===state.mode)return state;
  drafts.set(state.mode,readSetup(state));
  const earlier=drafts.get(next);
  if(earlier)return readSetup(earlier);
  return readSetup({mode:next,room:sceneRoom[next],system:state.system});
}

export const roomNames = {living:'Living room', bedroom:'Bedroom', entry:'Entryway', office:'Office'};
export const taskNames:Record<Mode,string> = {
  blinds:'Window shades',movie:'Movie night',bedside:'Bedside lights',air:'Air purifier',
  voice:'Voice control',lighting:'Lighting',cleaning:'Cleaning',lock:'Door lock',doorbell:'Doorbell',camera:'Camera',
};
export const usesTapoCard=(s:Setup)=>s.mode==='camera' && s.pick==='tapo' && s.storage==='local' && cameraFits(s);
// A recording requirement is not a SKU. Count its missing price without
// inventing a product, quantity, link or store in a cart.
export function taskPrices(s:Setup,prices:(number|undefined)[]) {
  return usesTapoCard(s) && !s.cardOwned ? [...prices,undefined] : prices;
}
export const usesWindow = (s: Setup) => s.mode==='blinds' || s.mode==='movie';
export const needsMeasure = (s: Setup) => usesWindow(s) && ['wand','roller','curtain'].includes(s.fit);
// A nearby Bluetooth connection cannot stand in for a voice assistant hub.
export const needsBridge = (s:Setup) => usesWindow(s) && s.fit==='wand' && s.system!=='any' &&
  (s.control==='near' || (s.system==='apple' && s.control==='mini'));
export const systemNames = {any:'Any system',apple:'Apple Home',google:'Google Home',alexa:'Alexa'};
export const needsFit = (s: Setup) => usesWindow(s)
  ? s.fit==='unknown' || (needsMeasure(s) && !s.measured) || needsBridge(s)
  : (!!checkFor(s) && !s.checked) || (s.mode==='voice' && s.system==='apple') ||
    (s.mode==='camera' && !cameraFits(s));
export const measureText = {
  wand:'I checked the twist wand on each blind (6.2–10.2 mm or 12 mm in diameter).',
  roller:'I measured the width and drop of each opening and will check the mount and shade size.',
  curtain:'I checked my U track and counted the panels that need to move independently.',
};

export function readSetup(value:unknown):Setup {
  const result:Setup = {mode:'blinds',fit:'unknown',control:'near',lamp:'dim',tone:'amber',
    storage:'local',tilt:32,brightness:72,angle:50,cinema:false,windows:1,ceiling:0,room:'living',system:'any',measured:false,
    level:45,pick:null,extras:[],checked:false,cardOwned:false};
  if (!value || typeof value!=='object') return result;
  const raw = value as Record<string,unknown>;
  for (const [key,allowed] of Object.entries(options)) {
    const choice = raw[key];
    if (typeof choice==='string' && (allowed as readonly string[]).includes(choice))
      Object.assign(result,{[key]:choice});
  }
  for (const k of ['tilt','brightness','angle','level'] as const) {
    const n=raw[k];
    if (typeof n==='number' && Number.isInteger(n) && n>=0 && n<=100) result[k]=n;
  }
  result.cinema=raw.cinema===true;
  if (result.system==='apple' && result.control==='mini') result.control='near';
  result.measured=raw.measured===true && needsMeasure(result);
  if(typeof raw.windows==='number' && Number.isInteger(raw.windows) && raw.windows>=1 && raw.windows<=8) result.windows=raw.windows;
  if(typeof raw.ceiling==='number' && Number.isInteger(raw.ceiling) && raw.ceiling>=0 && raw.ceiling<=9999) result.ceiling=raw.ceiling;
  result.pick=choicesFor(result).find(c=>c.id===raw.pick)?.id??null;
  result.checked=!!checkFor(result) && raw.checked===true && (raw.pick==null || raw.pick===result.pick);
  result.extras=allowedExtras(result,raw.extras);
  result.cardOwned=raw.cardOwned===true && usesTapoCard(result);
  return result;
}

// Only fixed options and bounded numbers may travel in a link. Never share the
// budget, a user's measurement confirmation, seller URLs or browser identifiers.
export function publicPlanFragment(raw:Setup) {
  const s=readSetup(raw);
  const fields=[s.mode,s.room,s.system,s.fit,s.control,s.windows,s.lamp,s.tone,s.storage,s.tilt,s.brightness,s.angle,Number(s.cinema)];
  if(s.pick || s.extras.length || s.level!==45) {
    return '#studio-plan-2.'+[...fields,s.pick??'-',s.level,s.extras.join(',')||'-'].join('.');
  }
  return '#studio-plan-1.'+fields.join('.');
}
export function readPlanFragment(hash:string):Setup|null {
  const prefix=hash.startsWith('#studio-plan-2.')?'#studio-plan-2.':'#studio-plan-1.';
  if(!hash.startsWith(prefix) || hash.length>196) return null;
  const [mode,room,system,fit,control,count,lamp,tone,storage,tilt,brightness,angle,cinema,pick,level,extras]=hash.slice(prefix.length).split('.');
  const next=readSetup({mode,room,system,fit,control,windows:Number(count),lamp,tone,storage,
    tilt:Number(tilt),brightness:Number(brightness),angle:Number(angle),cinema:cinema==='1',
    pick,level:Number(level),extras:extras?.split(',')});
  return publicPlanFragment(next)===hash ? next : null;
}

export function readWindowLink(hash:string,draft?:Setup):Setup|null {
  const m=/^#studio-window-(wand|roller|curtain)(?:-(apple|alexa|google))?$/.exec(hash);
  if(!m) return null;
  const existing=draft && usesWindow(draft) && draft.fit===m[1] ? draft : undefined;
  // A local return from the profile can reuse preferences. Shared plan links
  // remain separate, and measurement confirmation always belongs to this visit.
  return readSetup({room:'bedroom',...existing,mode:'blinds',fit:m[1],
    system:m[2]??existing?.system??'any',measured:false});
}

// A demonstration is not proof of compatibility. Keep unsuitable hardware
// out of the suggestion even if another part of a routine can still work.
export function planFor(s:Setup):{items:PlanItem[]; advice:string; title:string} {
  const base=corePlan(s);
  if(base.items.length) base.items.push(...allowedExtras(s,s.extras).filter(id=>!base.items.includes(id)));
  return base;
}

function corePlan(s:Setup):{items:PlanItem[];advice:string;title:string} {
  const room=roomAdvice(s);
  if(room) return room;
  if (needsBridge(s)) return s.system==='apple' ? {items:[],title:'Choose a bridge for Apple Home',
    advice:'Choose Hub 2 or use your own compatible Matter bridge.'} :
    {items:[],title:'Choose a hub for '+systemNames[s.system],
    advice:'Choose Hub Mini, Hub 2 or a compatible SwitchBot hub you already have.'};
  if (s.mode==='cleaning') return {
    items:['vacuum'],title:'Plan a clear route',
    advice:'Measure your thresholds and leave room for the dock near an outlet. The path is illustrative.',
  };
  if (s.mode==='lighting') return s.lamp==='switch'
    ? {items:['plug'],title:'Keep your current bulb',advice:'Check that your lamp turns back on when power returns and stays within the plug’s load limit.'}
    : {items:['bulb'],title:s.lamp==='dim'?'Adjust the brightness':'Choose a color',
      advice:'Check your bulb socket, shade clearance and Wi-Fi. Leave the lamp switch on.'};
  const movie=s.mode==='movie';
  const items:PlanItem[] = movie ? ['bulb'] : [];
  if(s.fit==='roller') return {items:['roller',...items],title:'Replace the shade',
    advice:'This option replaces the entire shade. Match your measurements to the offered size before buying.'};
  if(s.fit==='curtain') return {items:['curtain',...items],title:'Move a curtain along a U rail',
    advice:'Choose the U-rail version. Plan for one motor per independently moving panel.'};
  if (s.fit==='other') return {items,title:'Blind Tilt won’t fit',
    advice:movie?'Use a dimmable bulb on its own. Choose a different motor for these blinds.':
      'Blind Tilt needs horizontal slats and a twist wand. For a roller shade or vertical blinds, look for a different mechanism.'};
  items.unshift('blinds');
  if (s.control==='remote') items.push('hub');
  if (s.control==='mini' && s.system!=='apple') items.push('mini');
  const control = {
    near:'Use the app nearby over Bluetooth.',
    remote:'Hub 2 is one option for remote control. Check Wi-Fi and bundle contents.',
    mini:s.system==='apple'?'The standard Hub Mini cannot bridge to Matter.':'Hub Mini adds remote app control. This standard model does not bridge to Matter.',
    owned:'Check that your SwitchBot hub supports Blind Tilt and the action you need.',
  }[s.control];
  return { items, title:movie?'Plan a movie night':['remote','mini'].includes(s.control)?'Control blinds from away':'Tilt your existing blinds',
    advice:(s.fit==='unknown'?'Check for horizontal slats and a twist wand. ':'')+control+
      (movie?' Preview only. Verify bulb fit and set up each device separately.':'') };
}

export function checkBudget(prices:(number|undefined)[],ceiling:number) {
  const priced=prices.filter((v):v is number=>v!==undefined && Number.isFinite(v) && v>0);
  const knownCents=priced.reduce((sum,v)=>sum+Math.round(v*100),0);
  const complete=priced.length===prices.length && prices.length>0;
  const excess=ceiling>0 ? knownCents-100*ceiling : 0;
  const status=!ceiling?'none':excess>0?'over':complete?'within':'partial';
  const message=status==='over'?(complete?'':'At least ')+'$'+(excess/100).toFixed(2)+' over your limit.':
    status==='partial'?'Check missing prices before counting this plan as within budget.':
    status==='within'?'Within your budget before tax and shipping.':'';
  return {status,message};
}

// Only suggest explicitly priced choices. Never drop a required hub,
// invent a missing price, or describe a partial subtotal as affordable.
export function budgetOption(s:Setup,price:Partial<Record<PlanItem,number>>) {
  if (!s.ceiling || !needsMeasure(s) || needsFit(s)) return;
  const hasPrice=(id:PlanItem)=>Number.isFinite(price[id]) && (price[id]??0)>0;
  if(!planFor(s).items.every(hasPrice)) return;
  const controls:Setup['control'][]=[s.control];
  if(s.fit==='wand' && s.control==='remote' && s.system!=='apple' && hasPrice('mini')) controls.push('mini');
  if(s.fit==='wand' && s.system==='any' && (s.control==='mini'||s.control==='remote')) controls.push('near');
  for(let windows=s.windows;windows>=1;windows--) for(const control of controls) {
    const items=planFor({...s,control,windows}).items;
    const prices=items.flatMap(id=>Array<number>(['blinds','roller','curtain','solar'].includes(id)?windows:1).fill(price[id]!));
    const status=checkBudget(prices,s.ceiling).status;
    if(status!=='within') continue;
    if(windows===s.windows && control===s.control) return;
    const kind=s.fit==='curtain'?'panel':s.fit==='roller'?'shade':'blind';
    const amount=formatSum(prices);
    const scope=control===s.control?'':control==='mini'?' · Hub Mini instead (no Matter)':' · Bluetooth only';
    return {windows,control,label:'Try '+windows+' '+kind+(windows===1?'':'s')+scope+' · '+amount};
  }
}

export function formatSum(prices: number[]) {
  const cents=prices.reduce((sum,p)=>sum+Math.round(p*100),0);
  return new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents/100);
}
export function budget(prices: (number|undefined)[]) {
  const known=prices.filter((p):p is number=>typeof p==='number' && Number.isFinite(p) && p>0);
  const amount=formatSum(known);
  if (!known.length) return 'Check prices on the product pages';
  if (known.length!==prices.length) return amount+' subtotal · '+known.length+' of '+prices.length+' priced';
  return amount+' total before tax and shipping';
}

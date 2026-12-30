import { devices, readSetup, systemNames, type Device, type Mode, type Setup } from './setup-plan.ts';
import { roomCard } from './room-card.ts';
import { cameraKit } from './camera-kit.ts';

type Model = Exclude<Device,'hub'>;
type Task = Exclude<Mode,'movie'>;
export type Art = {slug:string;image:string;alt:string;systems:string};
export type PicksCatalog = Partial<Record<Model,Art>>;
type Pick = {label:string;name:string;note:string;href:string;action:string;art?:Art};

// Copy is specific to the US variant. Retire it on a catalog replacement rather
// than inheriting the predecessor’s setup advice or its illustration.
const models = {
  vacuum: ['B09NM56KJM','Roborock Q5+','Mapped cleaning','LiDAR maps your rooms. Leave space by an outlet for the self-emptying dock.'],
  robot: ['B094NYHTMF','Roomba j7+','Cord detection','It can spot charging cords, but may miss small objects. Clear loose cables first.'],
  speaker: ['B09B8V1LZ3','Echo Dot (5th gen)','Voice & music','For timers and music without a screen. You’ll need Wi-Fi, an Amazon account and the Alexa app.'],
  display: ['B0BLS3Y632','Echo Show 8 (3rd gen)','Visual reminders','See reminders on an 8-inch screen. Check your video services before choosing Alexa.'],
  nest: ['B08R8N3Q7C','Nest Hub (2nd gen)','Google Home','Check each device you want to control. A camera feed may time out on the display.'],
  bulb: ['B08WZN4JW2','Wyze Bulb Color','One lamp','Dim or change colors in the app. Check for an E26 socket and 2.4 GHz Wi-Fi.'],
  plug: ['B091FXQQMQ','Kasa Mini 2-pack','On/off only','Keep the bulb. Test that your lamp switches back on when power returns. These plugs can’t dim it.'],
  hue: ['B096YFWVVS','Philips Hue Starter Kit','Two lights','Check that the box includes two E26 color bulbs and the Hue Bridge. Leave the switches on.'],
  blinds: ['B0B4D95FZW','SwitchBot Blind Tilt','Tilt the slats','For horizontal blinds with a twist wand. This motor won’t raise the blind.'],
  purifier: ['B09BJMY8HL','Levoit Core 300S','Room coverage','Compare coverage at the same air change rate. Allow for replacement filters.'],
  deadbolt: ['B0CPLS7F28','Yale Assure Lock 2 Wi-Fi','Replace the lock','Check your door thickness and backset. The bolt should slide freely with the door closed.'],
  retrofit: ['B082VXK9CK','August Wi-Fi Smart Lock','Keep the key','Keep the outside cylinder. Match the adapter to your deadbolt and check inside clearance.'],
  bell: ['B08CKHPP52','Ring Video Doorbell Wired','Wired doorbell','Check transformer compatibility, indoor chime options and the cost of recording.'],
  camera: ['B0B1N5HW22','Blink Outdoor 4','Battery power','Check the Sync Module in your kit.'],
  tapo: ['B0CH45HPZT','Tapo C120','Plug-in power','Keep the power adapter indoors.'],
} as const satisfies Record<Model,readonly string[]>;

export function pickModel(p:{slug:string;asin?:string;catalogActive?:boolean}):Model|undefined {
  if(!p.catalogActive)return;
  return (Object.keys(models) as Model[]).find(id=>devices[id]===p.slug && models[id][0]===p.asin);
}

const headings = {
  cleaning:'Which vacuum fits your floors?',
  voice:'Would you use a screen?',
  lighting:'Plug or smart bulb?',
  blinds:'What moves your blinds?',
  bedside:'One lamp or a pair?',
  air:'Will it cover your room?',
  lock:'Want to keep your key?',
  doorbell:'Is your door wired?',
  camera:'Is there an outlet nearby?',
} as const;
const other:Partial<Record<Model,Model>> = {
  vacuum:'robot',robot:'vacuum',speaker:'display',display:'speaker',plug:'bulb',hue:'bulb',
  deadbolt:'retrofit',retrofit:'deadbolt',tapo:'camera',camera:'tapo',
};
const setup=(label:string,name:string,note:string):Pick=>({label,name,note,href:'#studio',action:'Review setup'});
const windows='/plans/automate-blinds/';
const cameras='/plans/front-door/#camera-power';

function nextStep(s:Setup, id:Model):Pick {
  if(id==='blinds'){
    const text=s.system==='apple'?'Check your Matter bridge and Apple Home controller before buying.':
      s.control==='owned'?'Check whether your hub supports Blind Tilt before adding another.':
      s.control==='near'?'Nearby Bluetooth works without a hub. Remote control needs a compatible hub.':
      'Check whether the kit includes the hub you selected for remote control.';
    return {label:'Hub check',name:'Control from away',note:text,action:'Check hub options',href:windows};
  }
  if(id==='nest')return {label:'Camera feed',name:'Already have a Tapo C120?',note:'Link the Tapo account first. Check live view limits before choosing a display.',href:'/product/tapo-c120-security-camera/#nest-view',action:'Check live view'};
  if(id==='bell')return {label:'No doorbell wiring',name:'Consider a porch camera',note:'Battery cameras can show visitors, but they don’t give guests a doorbell button.',href:cameras,action:'Compare camera kits'};
  if(id==='purifier')return setup('Alternative','SwitchBot Air Purifier','Measure the room first. Compare filter costs and airflow before switching models.');
  return setup(systemNames[s.system],'Check another setup','We haven’t verified a second option here for your home system.');
}

export function roomPicks(catalog:PicksCatalog,task:string,plan:Setup|null,slug?:string,planOnly=false){
  const mode=Object.hasOwn(headings,task)?task as Task:undefined;
  const s=plan??readSetup({mode});
  const card=roomCard(s);
  const heading=mode?headings[mode]:'Review your setup';
  const single=(pick:Pick)=>({heading,options:[pick],compare:''});
  if(!mode || s.mode!==mode)
    return single(setup('Setup','Choose your room','Pick a device in the room above to see what it needs.'));
  if(card.blocked || !card.profile)
    return single(setup('Before you buy',card.title||'Check your setup',card.note));
  const id=card.primary as Model;
  const art=catalog[id];
  if(planOnly || !art || (slug!==undefined && slug!==art.slug))
    return single(setup('Before you buy','Confirm the model','Check the exact device in your room plan before comparing options.'));
  function product(key:Model):Pick|undefined {
    const art=catalog[key];
    if(!art || (s.system!=='any' && !art.systems.split(' ').includes(s.system)))return;
    const [,name,label,copy]=models[key];
    const note=key==='camera'||key==='tapo'?cameraKit({...s,pick:key}).guidance:copy;
    return {label,name,note,art,href:'/product/'+art.slug+'/',action:'View details'};
  }
  const first=product(id);
  if(!first)return single(setup('Compatibility',systemNames[s.system]+' support unverified','We haven’t confirmed '+models[id][1]+' for this system. Check your requirements first.'));
  const alternate=id==='bulb'?(mode==='bedside'?'hue':'plug'):other[id];
  const second=alternate && product(alternate);
  // A comparison must cover both visible models. The camera guide covers
  // Blink and Tapo, unlike the generic Blink vs Arlo product comparison.
  const compare=second?(mode==='camera'?cameras:'room'):'';
  return {heading,options:[first,second||nextStep(s,id)],compare};
}

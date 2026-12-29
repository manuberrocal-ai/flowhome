import {cameras,cameraFits,type CameraId} from './camera-kit.ts';
import type {Mode,PlanItem,Setup} from './setup-plan.ts';

// Public links describe a scenario, never a retailer URL, a price or a fit
// confirmation. Only registered primary models may open a preset.
type Entry=[string,string,Mode,PlanItem,Partial<Pick<Setup,'lamp'|'system'>>?];
const entries:Entry[]=[
  ['floor','roborock-q5-plus','cleaning','vacuum'],
  ['floor-alt','irobot-roomba-j7-plus','cleaning','robot'],
  ['floor-combo','switchbot-k10-pro-combo','cleaning','botVacuum'],
  ['speaker','echo-dot-5th-gen','voice','speaker',{system:'alexa'}],
  ['display','echo-show-8-3rd-gen','voice','display',{system:'alexa'}],
  ['display-alt','google-nest-hub-2nd-gen','voice','nest',{system:'google'}],
  ['outlet','tp-link-kasa-smart-plug-mini','lighting','plug',{lamp:'switch'}],
  ['single-outlet','switchbot-plug-mini','lighting','botPlug',{lamp:'switch'}],
  ['lamp','wyze-bulb-color','lighting','bulb',{lamp:'color'}],
  ['bedside-kit','philips-hue-white-color-starter-kit','bedside','hue'],
  ['room-air','levoit-core-300s-air-purifier','air','purifier'],
  ['room-air-alt','switchbot-air-purifier','air','botAir'],
  ['deadbolt','yale-assure-lock-2-wifi','lock','deadbolt'],
  ['retrofit','august-wifi-smart-lock','lock','retrofit'],
  ['retrofit-alt','switchbot-lock-pro','lock','botLock'],
  ['wired','ring-video-doorbell-wired','doorbell','bell'],
  [cameras.camera.route,cameras.camera.slug,'camera','camera'],
  [cameras.tapo.route,cameras.tapo.slug,'camera','tapo'],
];
export const roomDestination=(slug:string)=>{
  const entry=entries.find(e=>e[1]===slug);
  if(entry)return '/#studio-model-'+entry[0];
  if(slug==='switchbot-curtain-3')return '/#studio-window-curtain';
  if(slug==='switchbot-roller-shade')return '/#studio-window-roller';
  return '';
};
export function roomPreset(hash:string) {
  for(const pick of Object.keys(cameras) as CameraId[])for(const system of ['alexa','google'] as const){
    if(hash==='#studio-model-'+cameras[pick].route+'-'+system && cameraFits({pick,system}))
      return {mode:'camera' as const,pick,system};
  }
  const entry=entries.find(e=>hash==='#studio-model-'+e[0]);
  if(!entry)return null;
  const [,,mode,pick,settings]=entry;
  return {mode,pick,...settings};
}

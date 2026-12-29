import type {Setup} from './setup-plan.ts';

// The camera is the item on the store button. Media, a compatible module
// and subscription costs must never be implied by the camera's price.
export const cameras = {
  camera: {slug:'blink-outdoor-4',asin:'B0B1N5HW22',model:'Blink Outdoor 4',route:'outdoor',
    power:'Battery power',spec:'https://support.blinkforhome.com/en_US/1801814',
    storage:'https://support.blinkforhome.com/en_US/sync-module-2-local-storage-operation'},
  tapo: {slug:'tapo-c120-security-camera',asin:'B0CH45HPZT',model:'Tapo C120',route:'outdoor-plug',
    power:'Power cable',spec:'https://www.tp-link.com/us/home-networking/cloud-camera/tapo-c120/',
    storage:'https://static.tp-link.com/upload/manual/2024/202410/20241030/7106511094_Tapo%20C120%28US%291.0_QIG_V1.pdf'}
} as const;
export type CameraId=keyof typeof cameras;
type Identity={slug?:unknown;asin?:unknown;model?:unknown};
export function cameraId(p:Identity) {
  return (Object.keys(cameras) as CameraId[]).find(key=>{
    const model=cameras[key];
    return p.slug===model.slug && p.asin===model.asin && p.model===model.model;
  });
}
type Selection=Pick<Setup,'pick'|'system'|'storage'>;
export function cameraFits({pick,system}:Pick<Selection,'pick'|'system'>){
  return system==='any'||system==='alexa'||(system==='google' && pick==='tapo');
}

// Preserve earlier plans with an implicit Blink choice. A change of ecosystem
// can invalidate it, but can never silently replace a battery with a cable.
export function cameraKit(s:Selection) {
  const id=s.pick==='tapo'?'tapo':'camera';
  const model=cameras[id];
  const local=s.storage==='local';
  const fits=cameraFits(s);
  const guidance=!fits ? s.system==='apple'
    ? 'Neither camera has verified Apple Home support here. Keep Apple Home selected if it’s essential.'
    : 'For Google Home, choose Power cable if you can reach an indoor outlet. We haven’t verified Blink for Google Home.'
    : id==='camera'
    ? local?'Check for a Sync Module 2 with a USB drive or a Sync Module XR with a microSD card. Sync Module Core cannot save clips locally.'
      :'Check for a compatible Sync Module and review Blink subscription fees for cloud clips after the trial.'
    : local?'Keep the power adapter indoors. For local recording, add a compatible microSD card to the camera.'
      :'Keep the power adapter indoors. Check Tapo Care subscription fees for cloud recording.';
  return {id,model,fits,guidance,source:local?model.storage:model.spec,
    title:!fits?'Check your home system':local?'Save clips at home':'Save clips in the cloud',
    equipment:id==='tapo'?(local?'Camera + microSD card':'Camera + Tapo Care'):
      (local?'Camera + Sync Module + storage':'Camera + Sync Module + Blink plan')} as const;
}

export function cameraLink(p:Identity,system:string='open'){
  const id=cameraId(p);
  if(!id || !['open','any','alexa','google'].includes(system))return '';
  const choice=system==='alexa'||system==='google'?system:'any';
  if(!cameraFits({pick:id,system:choice}))return '';
  return '/#studio-model-'+cameras[id].route+(choice==='any'?'':'-'+choice);
}

// A same-tab handoff carries one quiz cap for one minute. It must not
// become part of a public URL, an affiliate request or a saved preset.
const key='flowhome:camera-limit:v1';
const validCap=(n:unknown)=>n===50||n===150;
export function passCameraLimit(hash:string,limit:number|undefined,space:string,now=Date.now()){
  try{
    sessionStorage.removeItem(key);
    if(validCap(limit))sessionStorage.setItem(key,JSON.stringify({hash,limit,space,now}));
  }catch{ /* The room can still open when browser storage is disabled. */ }
}
export function takeCameraLimit(hash:string,space:string,now=Date.now()):number{
  try{
    const raw=sessionStorage.getItem(key);
    if(!raw)return 0;
    sessionStorage.removeItem(key);
    const record=JSON.parse(raw);
    if(record?.hash===hash && record.space===space && validCap(record.limit) &&
      Number.isSafeInteger(record.now) && record.now<=now && now-record.now<60_000)return record.limit;
  }catch{ /* Ignore invalid or unavailable session data. */ }
  return 0;
}

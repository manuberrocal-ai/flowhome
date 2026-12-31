import {cameraFeatures} from './camera-intent.ts';

type Choice={placement:string;power:string;recording:string};
export function cameraChoices(params:URLSearchParams):Choice{
  const accepted=(name:string,options:string[])=>{
    const value=params.get(name)||'';
    return options.includes(value)?value:'';
  };
  if(params.get('space')!=='camera')return {placement:'',power:'',recording:''};
  return {placement:accepted('placement',['outdoor','indoor','both']),power:accepted('power',['battery','outlet']),
    recording:accepted('recording',['local'])};
}
export function fitsCamera(p:Parameters<typeof cameraFeatures>[0],choice:Choice) {
  if(!choice.placement&&!choice.power&&!choice.recording)return true;
  const {slug,category,model,asin,cameraFit}=p;
  // The compact key is created by cameraFit on the reviewed build records.
  // Recheck the exact model, category and ASIN on every quiz refresh.
  const fit=cameraFeatures({slug,category,model,asin,cameraFit});
  if(!fit || (choice.power && choice.power!==fit.power))return false;
  return (!choice.recording||fit.local) && (!['outdoor','both'].includes(choice.placement)||fit.outdoor) &&
    (!['indoor','both'].includes(choice.placement)||fit.indoor);
}
export function cameraSummary(choice:Choice){
  return [choice.placement==='outdoor'?'Outdoors':choice.placement==='indoor'?'Indoors':choice.placement==='both'?'Indoor & outdoor':'',
    choice.power==='battery'?'Battery':choice.power==='outlet'?'Indoor outlet':'',
    choice.recording?'Local recording option':''].filter(Boolean).join(' · ');
}

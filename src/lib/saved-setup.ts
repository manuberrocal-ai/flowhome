// A deliberately saved setup is a snapshot of choices, never of offers,
// inventory or eligibility. On return the quiz validates the fields again.
import {readBudgetCode} from './buyer-budget.ts';
const key='flowhome:setup:v1:';
const lifetime=30*24*60*60*1000;
const fields=['goal','ecosystem','budget','installation','extra','space','rental','echo','power','placement','recording'];
function clean(params:URLSearchParams){
  const result=new URLSearchParams();
  for(const name of fields){
    const value=params.get(name);
    if(!value)continue;
    if(name==='budget'){
      if(value==='open'||readBudgetCode(value))result.set(name,value);
    }else if(/^[a-z0-9-]{1,32}$/.test(value))result.set(name,value);
  }
  return result;
}
export function rememberSetup(namespace:string,params?:URLSearchParams,now=Date.now()){
  try{
    if(!params)localStorage.removeItem(key+namespace);
    else {
      const snapshot=clean(params);
      if(!fields.slice(0,5).every(k=>snapshot.has(k)))return false;
      localStorage.setItem(key+namespace,JSON.stringify({query:snapshot.toString(),now}));
    }
  }catch{return false;}
  if(typeof document!=='undefined')document.dispatchEvent(new Event('flowhome:setup'));
  return true;
}
export function savedSetup(namespace:string,now=Date.now()){
  try{
    const rec=JSON.parse(localStorage.getItem(key+namespace)??'null');
    if(!rec)return;
    if(!Number.isSafeInteger(rec.now)||now<rec.now||now-rec.now>=lifetime||typeof rec.query!=='string'||rec.query.length>600){
      localStorage.removeItem(key+namespace);
      return;
    }
    const params=clean(new URLSearchParams(rec.query));
    if(!fields.slice(0,5).every(k=>params.has(k)))return;
    const label=['space','rental','echo','ecosystem','budget','installation'].flatMap(k=>{
      const value=params.get(k);
      if(!value || value==='open')return [];
      if(k==='rental'||k==='echo')return value==='yes'?[k==='rental'?'Rental':'Own Echo']:[];
      if(k==='budget')return ['Up to $'+readBudgetCode(value)];
      return [value[0].toUpperCase()+value.slice(1).replaceAll('-',' ')];
    });
    return {cap:readBudgetCode(params.get('budget')??''),href:'/quiz/?'+params+'&resume=1#quiz-results',label:label.join(' · ')||'Saved quiz choices'};
  }catch{return;}
}

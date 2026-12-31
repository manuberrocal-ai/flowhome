import type { CollectionEntry } from 'astro:content';
import { catalogBenefit } from './catalog-card.ts';
import { c120Model } from './c120.ts';
import { comparisonConfigs } from './comparison-content.ts';
import { getProductDecision } from './product-decision.ts';
import { getInstallationEvidence } from './product-installation.ts';
import { getProductImage, getProductImageAlt } from './product-art.ts';
import { thumbnailPath } from './product-thumbnails.js';
import { needForProduct } from './catalog-needs.ts';
import { partner } from '../pages/product/_buying-path.ts';

type Product=CollectionEntry<'products'>['data'];
type PairLink={ slug:string; href:string; label:string };
export type CardModel={brand?:string;model?:string;slug:string;name:string;image:string;alt:string;use:string;check:string;choices:PairLink[]};

// Only surface a comparison when the model still matches its US editorial
// record. An identical category, a saved accessory or a similar name isn't a pair.
function summarize(p:Product):CardModel|undefined {
  const decision=getProductDecision(p);
  const installation=getInstallationEvidence(p);
  const image=thumbnailPath(getProductImage(p),240);
  let use=catalogBenefit(p);
  let check=decision?.quickCheck;
  if(!p.catalogActive || !installation || !decision || !image || !use)return;
  if(['eufy-security-indoor-cam-c120','tapo-c120-security-camera'].includes(p.slug)){
    const camera=c120Model(p);
    if(!camera)return;
    use=camera.notes;
    check='For card recording, use a compatible microSD card up to '+camera.storageLimit+' GB.';
  }else if(p.slug==='roborock-q5-plus' && p.asin==='B09NM56KJM'){
    use='LiDAR maps the rooms. The dock empties the dustbin.';
  }else if(p.slug==='irobot-roomba-j7-plus' && p.asin==='B094NYHTMF'){
    use='PrecisionVision helps spot obstacles. Clear loose cords before a run.';
  }else if(p.slug==='wyze-bulb-color' && p.asin==='B08WZN4JW2'){
    check='Check the E26 socket and 2.4 GHz Wi-Fi. Leave the lamp powered.';
  }
  if(!check)return;
  return {slug:p.slug,brand:p.brand,model:p.model,name:p.name,image,alt:getProductImageAlt(p),use,check,choices:[]};
}

export function cardComparisons(products:Product[]):Map<string,CardModel>{
  const candidates=new Map<string,CardModel>();
  const seen=new Set<string>();
  for(const product of products){
    const {slug}=product;
    if(seen.has(slug)){candidates.delete(slug);continue;}
    seen.add(slug);
    const model=summarize(product);
    if(model)candidates.set(slug,model);
  }
  function connect(first:string,second:string,href:string,label:string){
    const a=candidates.get(first);
    if(!a || !candidates.has(second) || first===second || a.choices.some(c=>c.slug===second))return;
    a.choices.push({slug:second,href,label});
  }
  for(const {slugs} of comparisonConfigs){
    if(!slugs.every(slug=>candidates.has(slug)))continue;
    const href='/compare/'+slugs.join('-vs-')+'/';
    for(const first of slugs)for(const second of slugs){
      connect(first,second,href,slugs.length===2?'Read the full comparison':'Read the '+slugs.length+'-model guide');
    }
  }
  // Reuse explicit decisions in the existing comparison tool. Never describe
  // a hub and the blind motor that it controls as competing products.
  const eligible=new Set(candidates.keys());
  for(const first of ['tp-link-kasa-smart-plug-mini','tp-link-kasa-smart-dimmer-hs220','google-nest-hub-2nd-gen']){
    const second=partner(first,eligible,[]);
    if(!second)continue;
    for(const [left,right] of [[first,second],[second,first]]){
      const lamp=first==='tp-link-kasa-smart-plug-mini';
      const href=lamp?'/compare/smart-plug-vs-smart-bulb/':
        '/compare/?'+new URLSearchParams({first:left,second:right,show:'diff'}).toString()+'#picker-heading';
      connect(left,right,href,lamp?'Read the lamp guide':'Compare all differences');
    }
  }
  // The C120 guide answers a model-name question. Outdoor shoppers instead
  // need a choice between wired and battery power on a real outdoor model.
  const porch=products.filter(p=>needForProduct(p)==='porch' && candidates.get(p.slug)?.choices.length);
  for(const {slug:first} of porch) for(const {slug:second} of porch) {
    if(first===second)continue;
    const href='/compare/?'+new URLSearchParams({first,second,show:'diff'}).toString()+'#picker-heading';
    connect(first,second,href,'Compare all differences');
  }
  return new Map([...candidates].filter(([,model])=>model.choices.length));
}

import type {CollectionEntry} from 'astro:content';
import {buildAffiliateUrl} from './amazon.ts';
import {getInstallationEvidence} from './product-installation.ts';

export const alexaGuide = {
  title:'Which Alexa Smart Home Devices Should You Buy?',
  description:'Compare Echo Dot and Echo Show 8, or add a smart plug, porch camera, video doorbell or thermostat to your Echo. Check each setup before you buy.',
};

const tasks = [
  ['echo-dot-5th-gen','B09B8V1LZ3','Echo Dot 5th Gen','voice','voice','Voice only','Echo Dot'],
  ['echo-show-8-3rd-gen','B0BLS3Y632','Echo Show 8 3rd Gen','screen','movie','With a screen','Echo Show 8'],
  ['tp-link-kasa-smart-plug-mini','B091FXQQMQ','EP10 (EP10P2 two-pack)','lamp','lighting','Lamp on/off','Kasa plug'],
  ['blink-outdoor-4','B0B1N5HW22','Blink Outdoor 4','porch','camera','Watch the porch','Blink Outdoor 4'],
  ['ring-video-doorbell-wired','B08CKHPP52','Ring Video Doorbell Wired','door','doorbell','Doorbell alerts','Ring Wired'],
  ['amazon-smart-thermostat','B08J4C8871','Amazon Smart Thermostat','climate','thermometer','Adjust heat','Thermostat'],
] as const;

// Never put a replacement generation or a different package behind a named choice.
export function alexaChoice(p:CollectionEntry<'products'>['data']) {
  if(!p.catalogActive || !p.asin || p.affiliateUrl!==buildAffiliateUrl(p.asin) || !getInstallationEvidence(p))return;
  const match=tasks.find(([slug,asin,model])=>p.slug===slug&&p.asin===asin&&p.model===model);
  if(!match)return;
  const [slug,,,id,icon,task,device]=match;
  return {slug,id:'alexa-'+id,icon,task,device,echo:id==='voice'||id==='screen'};
}

import { cameraFeatures } from './camera-intent.ts';

export const homeNeeds = [
  { key:'porch', label:'Watch the porch', image:'tapo-c120-security-camera', goal:'security', space:'camera',
    tip:'Check outdoor Wi-Fi and power. The Tapo C120 needs an indoor outlet for its adapter.' },
  { key:'lighting', label:'Control lights', image:'philips-hue-white-color-starter-kit', goal:'comfort', space:'',
    tip:'Use a plug for on/off control of a compatible lamp. For dimming, check the bulb or wall switch.' },
  { key:'floors', label:'Vacuum floors', image:'roborock-q5-plus', goal:'cleaning', space:'',
    tip:'Both models only vacuum. Need mopping too? Check before comparing dock sizes.' },
  { key:'blinds', label:'Tilt blinds', image:'switchbot-blind-tilt', goal:'comfort', space:'blinds',
    tip:'Check the tilt wand first. Blind Tilt turns the slats but doesn’t raise the blinds.' },
  { key:'entry', label:'Manage entry', image:'yale-assure-lock-2-wifi', goal:'security', space:'',
    tip:'For a lock, check the deadbolt and door fit. For a doorbell, check power and chime requirements.' },
  { key:'climate', label:'Adjust climate', image:'ecobee-smart-thermostat-premium', goal:'energy', space:'',
    tip:'Check your HVAC system and thermostat wiring with the manufacturer before buying.' },
] as const;

type Product = Parameters<typeof cameraFeatures>[0];
type NeedKey = typeof homeNeeds[number]['key'];

export const powerChoices = [
  { key:'outlet', label:'Indoor outlet', note:'Check that the cable reaches. The Tapo C120 power adapter must stay indoors.' },
  { key:'battery', label:'Battery', note:'Arlo needs recharging indoors. Blink uses lithium AAs and needs a Sync Module.' },
  { key:'unsure', label:'Not sure', note:'Check the cable route first. If you can’t reach an indoor outlet, compare battery cameras.' },
] as const;

export function readPower(params:URLSearchParams) {
  return readNeed(params)?.key==='porch' ? powerChoices.find(choice=>choice.key===params.get('power'))?.key : undefined;
}

export function needForProduct(product:Product): NeedKey | undefined {
  switch (product.category) {
    case 'security-camera': return cameraFeatures(product)?.outdoor ? 'porch' : undefined;
    case 'smart-lighting':
    case 'smart-plug': return 'lighting';
    case 'robot-vacuum': return 'floors';
    case 'smart-blinds': return 'blinds';
    case 'smart-lock':
    case 'video-doorbell': return 'entry';
    case 'smart-thermostat': return 'climate';
  }
}

export function readNeed(params:URLSearchParams) {
  const key = params.get('need');
  return homeNeeds.find(need => need.key === key);
}

export function writeNeed(params:URLSearchParams, key:string, power='') {
  if (homeNeeds.some(need => need.key===key)) params.set('need',key);
  else params.delete('need');
  if (key==='porch' && powerChoices.some(choice=>choice.key===power)) params.set('power',power);
  else params.delete('power');
}

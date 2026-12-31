import {approvedDestination} from './amazon-options.ts';
import {cameras} from './camera-kit.ts';

export const c120Models = {
  tapo: {
    ...cameras.tapo,
    label: 'Tapo C120',
    title: 'Tapo C120 Indoor & Outdoor Camera Setup | FlowHome',
    description: 'Can you put the Tapo C120 outside? Check indoor power, 2.4 GHz Wi-Fi, microSD recording and the Nest Hub live view limit before you buy.',
    summary: 'Indoor or outdoor use. Keep the power adapter indoors. You’ll need 2.4 GHz Wi-Fi and a power cable.',
    storageLimit: 512,
    notes: 'Indoors or outside with an indoor adapter.',
  },
  eufy: {
    slug: 'eufy-security-indoor-cam-c120', asin: 'B08571VZ3Q', model: 'Eufy Security Indoor Cam C120',
    label: 'eufy C120',
    title: 'eufy Indoor Cam C120 Setup & Storage | FlowHome',
    description: 'Check the fixed eufy Indoor Cam C120, plug-in power, 2.4 GHz Wi-Fi and local storage. Compare it with the outdoor-capable Tapo C120.',
    summary: 'Indoor use only. Check for the fixed T8400 family, plug-in power and 2.4 GHz Wi-Fi. Confirm the exact US version with the seller.',
    storageLimit: 128,
    notes: 'Indoor only. Check the fixed T8400 version.',
  },
} as const;

export const c120Path = '/compare/' + c120Models.eufy.slug + '-vs-' + c120Models.tapo.slug + '/';

// Only compare the capacity on the label. Model, speed and firmware still matter.
export const c120Cards = [32, 64, 128, 256, 512, 1000].map(gb => ({
  gb,
  label: gb === 1000 ? '1 TB or more' : gb + ' GB',
  fits: gb > c120Models.tapo.storageLimit ? 'neither' :
    gb > c120Models.eufy.storageLimit ? 'tapo' : 'both',
}));

export const cameraCards = {
  porch: {
    path: '/images/share/c120-porch.png',
    alt: 'Camera illustrations. Tapo C120 works outdoors with its power adapter indoors. The eufy Indoor Cam C120 is for indoor use only.',
  },
  nest: {
    path: '/images/share/c120-nest.png',
    alt: 'Tapo C120 and Nest Hub illustrations. Google Assistant stops the live view after 10 minutes. Ask again to restart it.',
  },
} as const;
export const c120Sources = {
  eufyFamily: 'https://service.eufy.com/article-description/eufy-Security-Complete-HomeBase-Compatibility-Guide',
  eufySpecs: 'https://service.eufy.com/article-description/Differences-Between-eufy-Indoor-Cams',
  eufyCard: 'https://service.eufy.com/article-description/Introducing-eufy-Indoor-Cam-2K',
  eufyContinuous: 'https://service.eufy.com/article-description/Continuous-Recording',
  tapoCard: 'https://www.tp-link.com/us/support/faq/3048/',
  tapoSpecs: cameras.tapo.spec,
  tapoManual: cameras.tapo.storage,
  tapoGoogle: 'https://www.tp-link.com/us/support/faq/4730/',
};
type Product = {slug?: string; asin?: string; model?: string; affiliateUrl?: string; catalogActive?: boolean};
const keys = ['tapo','eufy'] as const;

function matches(p:Product, target:{slug:string; asin:string; model:string}) {
  return p.catalogActive === true && p.slug === target.slug && p.asin === target.asin &&
    p.model === target.model && !!p.affiliateUrl && p.affiliateUrl === approvedDestination(target);
}
export function c120Model(p:Product) {
  const key = keys.find(id => matches(p,c120Models[id]));
  return key ? c120Models[key] : undefined;
}
export function c120Pair<T extends Product>(products:T[]) {
  const result = keys.map(id => products.filter(p => p.slug === c120Models[id].slug));
  if (result.some((group,i) => group.length !== 1 || !matches(group[0],c120Models[keys[i]]))) return undefined;
  return keys.map((id,i) => ({id, info:c120Models[id], product:result[i][0]}));
}
export function isNestDisplay(p:Product) {
  return matches(p,{slug:'google-nest-hub-2nd-gen',asin:'B08R8N3Q7C',model:'Google Nest Hub 2nd Gen'});
}

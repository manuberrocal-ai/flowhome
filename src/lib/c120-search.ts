import {normalizeCatalogText} from './search-text.js';

const allowed = new Set([
  'c120','tapo','tp','link','eufy','security','cam','cams','camera','cameras',
  'indoor','indoors','inside','outdoor','outdoors','outside','porch','front',
  'battery','powered','vs','versus','compare','for','the','a','on','and',
]);

// Only interpret explicit C120 requests. Extra requirements stay in the normal
// catalog search instead of silently claiming an accessory or system will work.
export function c120Search(query: string) {
  const terms: string[] = normalizeCatalogText(query)
    .replace(/\bc 120\b/g,'c120')
    .replace(/\bvs\./g,'vs')
    .replace(/\?$/,'')
    .split(' ');
  if (!terms.includes('c120') || terms.some(term=>!allowed.has(term))) return;
  const has = (word:string)=>terms.includes(word);
  if (has('tp') !== has('link') || (has('front') && !has('porch')) || (has('powered') && !has('battery'))) return;
  const outside = ['outdoor','outdoors','outside','porch'].some(has);
  const inside = ['indoor','indoors','inside'].some(has);
  const tapo = has('tapo') || has('tp');
  const eufy = has('eufy');
  const battery = has('battery');
  return {
    view: battery ? 'battery' : outside ? 'outside' : inside && !(tapo && eufy) ? 'inside' : 'choose',
    tapo: !battery && (!eufy || tapo),
    eufy: !battery && !outside && (!tapo || eufy),
  } as const;
}

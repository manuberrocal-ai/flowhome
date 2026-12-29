import type {CollectionEntry} from 'astro:content';
import {buildAffiliateUrl} from './amazon.ts';
import {documentedRole} from './buying-fit.ts';
import {cameraId} from './camera-kit.ts';
import {lampFit} from './lamp-fit.ts';
import {getInstallationEvidence} from './product-installation.ts';

type Device = CollectionEntry<'products'>['data'];
export const wandGuide = 'https://support.switch-bot.com/hc/en-us/articles/11696634725783-What-types-of-blinds-does-Blind-Tilt-support';

// A plan names a specific device. Never substitute an accessory, another pack or a search result.
export function planOffer(device: Device) {
  if (device.catalogActive !== true || !documentedRole(device) ||
      !device.asin || device.affiliateUrl !== buildAffiliateUrl(device.asin)) return;
  const camera = cameraId(device);
  if (camera && device.category === 'security-camera') return camera === 'camera' ? 'battery' : 'cable';
  const lamp = lampFit(device);
  if (lamp === 'plug' || lamp === 'bulb') return lamp;
  if (device.slug === 'switchbot-blind-tilt' &&
      getInstallationEvidence(device)?.sources.some(source => source.url === wandGuide)) return 'wand';
}

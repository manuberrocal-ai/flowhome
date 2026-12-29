import { dockFit } from './dock-fit.ts';
import { getInstallationEvidence } from './product-installation.ts';
import { lampFit } from './lamp-fit.ts';
import { documentedRole } from './buying-fit.ts';

export const rentalGuideSlug='best-smart-home-devices-for-renters';
export const rentalGuidePath='/best/'+rentalGuideSlug+'/';
type Device=Parameters<typeof lampFit>[0];

// A removable placement is a separate question from the work required to set it up.
// Do not promote every "light setup" product or infer permission from a category.
export function rentalFit(p:Device, now=new Date()){
  if(p.catalogActive!==true)return;
  const fit=getInstallationEvidence(p,now);
  if(!fit)return;
  if(fit.assessment==='plug-and-play')return {kind:'basic' as const,tip:'Check the outlet, network and house rules.'};
  if(fit.assessment!=='light-setup'||p.compatibilityVerificationEnabled===true)return;
  const cited=(url:string)=>fit.sources.some(source=>source.url===url);
  if(p.slug==='tapo-c120-security-camera' && p.brand==='TP-Link Tapo' && p.category==='security-camera' &&
      documentedRole(p) && cited('https://static.tp-link.com/upload/manual/2024/202410/20241030/7106511094_Tapo%20C120(US)1.0_QIG_V1.pdf')){
    return {kind:'shelf' as const,tip:'Set it on a shelf in a private space. Check permission to record, indoor power and cable reach. Skip the wall mount.'};
  }
  if(lampFit(p)==='hue' && cited('https://www.philips-hue.com/en-us/p/hue-white-and-color-ambiance-starter-kit-2-e26-smart-bulbs-60-w/046677562915') && cited('https://www.philips-hue.com/en-us/support/connect-hue-product/starter-kit')){
    return {kind:'bulbs' as const,tip:'Use your own E26 lamps and an accessible router Ethernet port for the bridge. Keep the original bulbs.'};
  }
  if(dockFit(p,now))return {kind:'dock' as const,tip:'Reserve floor space for a freestanding charging base. Check all three clearances.'};
}

export function rentalTopic(goal:string){
  if(goal==='security')return 'shelf placement';
  if(goal==='cleaning')return 'dock setup';
  if(goal==='comfort'||goal==='energy')return 'bulb and bridge setup';
}

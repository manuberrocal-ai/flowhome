import {modelFunction} from './model-functions.ts';
import {nestReference} from './amazon-options.ts';
import { getIdentityClaim } from './product-identity.ts';
import {isGarageKit} from './garage-fit.ts';
import {hubChoice} from './hub-picker.ts';
import { getProductDecision } from './product-decision.ts';
import { getInstallationEvidence, INSTALLATION_LABELS } from './product-installation.ts';

type Device = { compatibilityVerificationEnabled?: boolean; name?: unknown; slug?: string; model?: unknown; asin?: unknown; category?: string; installation?: unknown; identityEvidence?: unknown; decisionSummary?: unknown };
const echo = 'https://digprjsurvey.amazon.com/csad/help/node/GHRYQ6GHE4A5TUD2';
// Documentary role only. A controller is not evidence for any other linked accessory.
const roles = [
  ['blink-outdoor-4','B0B1N5HW22','Blink Outdoor 4','alexa','Link your Blink and Alexa accounts for voice control. This battery camera needs a compatible Sync Module. Check which module comes with the kit.','https://support.blinkforhome.com/en_US/1801814','https://support.blinkforhome.com/en_US/sync-module-2-local-storage-operation'],
  ['google-nest-hub-2nd-gen','B08R8N3Q7C','Google Nest Hub 2nd Gen','google','Use the display or your voice to control compatible devices. Check support for the exact light, camera or thermostat you own.','https://store.google.com/us/product/nest_hub_2nd_gen?hl=en-US','https://support.google.com/googlehome/answer/7029485?hl=en'],
  ['tapo-c120-security-camera','B0CH45HPZT','Tapo C120','alexa google','View a live camera feed on a compatible display after linking Tapo. The camera needs 2.4 GHz Wi-Fi. Streaming sessions are time limited.','https://www.tp-link.com/us/home-networking/cloud-camera/tapo-c120/','https://www.tp-link.com/us/support/faq/4730/'],
  ['echo-dot-5th-gen','B09B8V1LZ3','Echo Dot 5th Gen','alexa','Voice requests through Alexa. Requires the Alexa app, an Amazon account and Wi-Fi.',echo,'https://digprjsurvey.amazon.com/csad/help/node/TdLI5SX5VhnxC6x6Ct?theme=light'],
  ['echo-show-8-3rd-gen','B0BLS3Y632','Echo Show 8 3rd Gen','alexa','Alexa voice requests with an 8-inch display. Check each service and linked device separately.',echo],
  ['tp-link-kasa-smart-plug-mini','B091FXQQMQ','EP10 (EP10P2 two-pack)','alexa google smartthings','EP10 US v1 on/off control. Confirm revision and account linking. A lamp must resume when power returns.','https://www.tp-link.com/us/home-networking/smart-plug/ep10/v1/'],
  ['roborock-q5-plus','B09NM56KJM','Roborock Q5+ Robot Vacuum','alexa google','Start a Q5 Series cleaning run by voice after linking the robot. Check dock space first.','https://us.roborock.com/pages/roborock-q5'],
] as const;
export function documentedRole(p: Device, system?: string) {
  // Do not reinstate a disputed or withdrawn graph signal from the static fallback.
  if (p.compatibilityVerificationEnabled === true) return undefined;
  const scoped = modelFunction(p,system);
  if (scoped) return scoped;
  const row = roles.find(([slug,asin,model,systems]) => slug === p.slug && asin === p.asin && model === p.model && (!system || systems.split(' ').includes(system)));
  if(row?.[0]==='tapo-c120-security-camera' && system==='alexa'){
    return {systems:row[3],function:row[4],source:row[5],setup:'https://www.tp-link.com/us/support/faq/2738/'};
  }
  return row && {systems:row[3], function:row[4], source:row[5], setup:row[6]};
}

export function packageNote(p: Device) {
  if(hubChoice(p)?.id==='hub-smartthings')
    return 'Look for GP-AEOHUBV3US. Aeotec Hub 2 lacks Z-Wave.';
  if(p.slug==='google-nest-hub-2nd-gen' && p.asin===nestReference)
    return 'Match the 7-inch 2nd gen. Check the US adapter, seller warranty and condition.';
  if(isGarageKit(p))return 'Verify the US kit and any required accessory.';
  const bundle = getIdentityClaim(p,'bundle');
  if (p.slug === 'arlo-essential-outdoor-camera') return 'HD · 2nd Gen · Pack size unconfirmed. Check 1 vs. 3 cameras.';
  if (bundle) return 'Documented kit: ' + bundle.value + '. Confirm the seller’s pack.';
  return (p.model && p.name !== p.model ? String(p.model) + ' · ' : '') + 'Check included items with the seller.';
}
export function buyingBrief(p: Device) {
  const decision = getProductDecision(p);
  const setup = getInstallationEvidence(p);
  const service = getIdentityClaim(p,'subscription');
  return {pack:packageNote(p), use:decision?.useCase, skip:decision?.reconsiderIf, cost:service?.value ?? 'Check required plans, hubs and installation costs.', effort:setup ? INSTALLATION_LABELS[setup.assessment] : 'Setup not verified'};
}

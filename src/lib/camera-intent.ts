import { getProductDecision } from './product-decision.ts';
import { getInstallationEvidence } from './product-installation.ts';

// These flags describe reviewed equipment, never the price or terms of a plan.
// Keep the same evidence gate for the task shelf and both searchable indexes.
const cameras = {
  arlo: { slug:'arlo-essential-outdoor-camera', asin:'B0DVNSQSD7', model:'Essential Outdoor HD Camera (2nd Generation)',
    outdoor:true, indoor:false, power:'battery', local:false, evidence:/integrated battery|battery is integrated/i },
  blink: { slug:'blink-outdoor-4', asin:'B0B1N5HW22', model:'Blink Outdoor 4',
    outdoor:true, indoor:false, power:'battery', local:true, evidence:/Sync Module 2.+USB.+Sync Module XR.+microSD/i },
  tapo: { slug:'tapo-c120-security-camera', asin:'B0CH45HPZT', model:'Tapo C120',
    outdoor:true, indoor:true, power:'outlet', local:true, evidence:/indoor use for the power adapter.+separate microSD/i },
  eufy: { slug:'eufy-security-indoor-cam-c120', asin:'B08571VZ3Q', model:'Eufy Security Indoor Cam C120',
    outdoor:false, indoor:true, power:'outlet', local:true, evidence:/indoor.only.+plug.in.+local recording.+microSD/i },
} as const;
type Key = keyof typeof cameras;
type Product = { category?:string; slug?:string; asin?:string; model?:string; decisionSummary?:unknown; installation?:unknown; cameraFit?:string };

export function cameraFit(product:Product): Key | undefined {
  if (product.category !== 'security-camera') return;
  const key = (Object.keys(cameras) as Key[]).find(k=>cameras[k].slug===product.slug);
  if (!key) return;
  const entry = cameras[key];
  if (entry.asin!==product.asin || entry.model!==product.model) return;
  // Only the short, already reviewed key is serialized into HTML. A raw product
  // with its source records must always pass the documentary checks below.
  if (product.cameraFit===key && !('decisionSummary' in product) && typeof product.installation!=='object') return key;
  const decision = getProductDecision(product);
  const setup = getInstallationEvidence(product);
  if (!decision || !setup || !entry.evidence.test(setup.requirements.join(' '))) return;
  if (entry.outdoor && !/\boutdoor\b/i.test(decision.useCase)) return;
  if (entry.indoor && !/\bindoor\b/i.test(decision.useCase)) return;
  return key;
}

export function cameraFeatures(product:Product) {
  const key = cameraFit(product);
  return key && cameras[key];
}

export function showRecordingOptions(panel:HTMLElement, keys:(string|undefined)[], local:boolean) {
  panel.hidden = !local || !keys.length;
  if (panel.hidden) return;
  for (const item of panel.querySelectorAll<HTMLElement>('[data-storage-model]')) {
    item.hidden = !keys.includes(item.dataset.storageModel);
  }
}

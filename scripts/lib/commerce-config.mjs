import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { validateCycleConfig, digest } from './commerce-cycle-core.mjs';

// A locally verified publisher and website are identifiers, never a grant of access.
// The optional file cannot change permissions, destinations, terms, or credentials.
export async function loadCommerceConfig(project) {
  const config=validateCycleConfig(JSON.parse(await readFile(join(project,'data/commerce-cycle.json'),'utf8')));
  delete config.localProductLinks;
  const cj=config.switchBotCJ;
  if(!cj) return config;
  let body;
  try { body=await readFile(join(project,'reports/commerce/switchbot-cj.local.json'),'utf8'); }
  catch(e) { if(e.code==='ENOENT') return config; throw e; }
  let binding;
  try { binding=JSON.parse(body); } catch { throw Error('invalid_local_cj_identity'); }
  const keys=['publisherCompanyId','websiteId'];
  if(!binding || typeof binding!=='object' || Object.keys(binding).length!==2 ||
    keys.some(k=>typeof binding[k]!=='string' || !/^[1-9]\d{0,17}$/.test(binding[k]) ||
      (cj[k]!=null && cj[k]!==binding[k])) || binding.publisherCompanyId===binding.websiteId) {
    throw Error('invalid_local_cj_identity');
  }
  for(const key of keys) cj[key]=binding[key];
  // Opt-in belongs only to the private Windows installation. Never enable public delivery here.
  try {
    const manifest=JSON.parse((await readFile(join(project,'reports/commerce/cj-windows.local.json'),'utf8')).replace(/^\uFEFF/,''));
    if(manifest.productLinks===true && manifest.enabled===true && keys.every(k=>manifest[k]===cj[k]) &&
      /^[a-f0-9]{64}$/.test(manifest.sha256)) config.localProductLinks=digest([binding,manifest.sha256]);
  } catch(e) { if(e.code!=='ENOENT') throw Error('invalid_cj_manifest',{cause:e}); }
  return config;
}

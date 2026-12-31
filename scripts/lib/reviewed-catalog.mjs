// Loopback only. Never expose a monitor, credentials, market research or commission data.
// Each read uses the existing CJ monitor, not a request to a merchant.
import {permitted,policy,publicOffers} from '../cloud/public-offers.mjs';
import {readMonitor,projectCJ} from './cj-projection.mjs';
import {loadCommerceConfig} from './commerce-config.mjs';
import {productKey} from './commerce-cycle-core.mjs';
import {readProducts} from './content-utils.mjs';
import registry from '../../data/commerce-market.json' with {type:'json'};
import templates from '../../data/commerce-cycle.json' with {type:'json'};
import profiles from '../../data/market-preview.json' with {type:'json'};

export async function reviewedCatalog({project,now=new Date(),rights=policy,config,monitor}) {
  const result={schemaVersion:1,generatedAt:now.toISOString(),products:[],unavailable:[],storeLinks:[]};
  if (!config) config=await loadCommerceConfig(project);
  if (!monitor) monitor=await readMonitor(project);
  if (!monitor || !config.localProductLinks) return result;
  // Match this build's identities. A private research price must never be a fallback.
  const catalogIdentities=Object.fromEntries(readProducts().map(t=>[t.slug,productKey(t.brand,t.model??t.name)]));
  const state={catalogIdentities};
  const projection=await projectCJ(project,monitor,state,config,registry,profiles,now);
  if (projection.status!=='ready') return result;
  const allowed=templates.switchBotCJ.templates.filter(t=>catalogIdentities[t.slug]===productKey('SwitchBot',t.model));
  result.storeLinks=projection.links.filter(l=>allowed.some(t=>t.slug===l.slug))
    .map(({slug,sourceUrl,url,observedAt,validUntil})=>({slug,sourceUrl,url,observedAt,validUntil}));
  const pid=config.switchBotCJ.websiteId;
  if (!permitted(rights,pid,now) || rights.source!=='cj' || monitor.feed?.status!=='complete') return result;
  const grant=monitor.account.productLinks;
  const expiry=Math.min(...[monitor.validUntil,grant.validUntil,rights.expiresAt].map(d=>Date.parse(d)));
  for(const item of [...projection.products,...projection.unavailable]) {
    const template=allowed.find(t=>t.slug===item.slug && t.model===item.model);
    if(!template||!rights.approvedVariants.includes(template.variantId))continue;
    const input=monitor.feed.rows.find(r=>r.variantId===template.variantId);
    if (!input || Date.parse(item.observedAt)>Date.parse(monitor.observedAt)) continue;
    const validUntil=new Date(Math.min(expiry,Date.parse(item.validUntil))).toISOString();
    const row={id:template.variantId,handle:template.handle,sku:template.sku,variant:template.pack,
      model:template.model,pack:item.pack,observedAt:item.observedAt,validUntil,available:item.available!==false};
    if(row.available) Object.assign(row,{name:item.name,category:item.category,purpose:item.purpose,
      conditions:item.conditions,cents:Math.round(item.price*100)});
    const checked=publicOffers({version:1,source:'cj',approval:rights.evidenceRef,base:grant.base,
      observedAt:monitor.observedAt,validUntil:new Date(expiry).toISOString(),rows:[row]},rights,pid,now);
    result.products.push(...checked.products);
    result.unavailable.push(...checked.unavailable);
  }
  result.storeLinks=result.storeLinks.filter(link=>!result.products.some(p=>p.slug===link.slug) &&
    !result.unavailable.some(p=>p.slug===link.slug));
  return result;
}

import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { digest, fresh } from './commerce-cycle-core.mjs';
import { loadCommerceConfig } from './commerce-config.mjs';
import { writeLocal } from './commerce-atomic.mjs';
import { projectCJ,readMonitor } from './cj-projection.mjs';
import { isSwitchBotBase, isSwitchBotDestination } from '../../src/lib/cj-switchbot-link.ts';

// Private preview only. A recent contract observation is a basis for planning,
// not a commission payment, a rate guarantee, a listing grant or a featured slot.
const directory='reports/commerce';
const read=async (project,path)=>JSON.parse(await readFile(resolve(project,path),'utf8'));
const proof=value=>typeof value==='string' && /^[a-f0-9]{64}$/.test(value);
const cents=price=>Number.isFinite(price) && price>0 && price<=100000 && Math.round(price*100)/100===price;

export async function roomTerms(project) {
  try {
    const data=await read(project,directory+'/room-sale-terms.local.json');
    if(data?.schemaVersion!==1 || !Array.isArray(data.sources) || !data.sources.length) return null;
    // Evidence documents must already exist locally. Never fetch a URL or
    // follow a supplied path outside the private evidence directory.
    for(const entry of data.sources) {
      if(!/^room-sale-[a-z0-9-]+\.local\.json$/.test(entry?.file) || !proof(entry.sha256)) return null;
      const local=await readFile(resolve(project,directory,entry.file),'utf8');
      if(digest(local)!==entry.sha256) return null;
      const record=JSON.parse(local);
      if(record.baseBps!==data.baseBps || record.observedAt!==data.observedAt ||
         record.validUntil!==data.validUntil || record.status!==data.status ||
         record.binding!==data.binding || record.program!==data.program ||
         record.variantDigest!==digest(data.variants))return null;
    }
    return data;
  } catch { return null; }
}

function termStatus(terms,config,state,now) {
  const cj=config.switchBotCJ;
  if(terms?.schemaVersion!==1 || terms.network!=='CJ' || terms.program!=='switchbot-cj-us' ||
     terms.market!=='US' || terms.currency!=='USD' || terms.status!=='active' ||
     !['https://members.cj.com','https://programs.api.cj.com'].includes(terms.origin) || !proof(terms.binding) ||
     terms.binding!==config.localProductLinks || !Array.isArray(terms.variants) ||
     !Number.isInteger(terms.baseBps) || terms.baseBps<1 || terms.baseBps>10000)
    return 'unconfirmed_terms';
  if(!fresh(terms,now,24) || Date.parse(terms.validUntil)>Date.parse(terms.observedAt)+86400000)
    return 'outside_review_window';
  const account=state.cjAccount, grant=account?.productLinks;
  if(cj?.enabled!==false || !cj.websiteId || account?.status!=='joined' ||
     grant?.status!=='ready' || grant.binding!==terms.binding ||
     !fresh(grant,now,config.maxOfferHours) || account.checkedAt!==grant.observedAt ||
     !isSwitchBotBase(grant.base,cj.websiteId))return 'unconfirmed_affiliation';
  return 'observed';
}

// The caller supplies ONLY the validated in-stock, exact-variant output of
// switchBotStore, never untrusted feed rows or a page-provided URL.
export function roomSales(products,terms,state,config,now) {
  const status=termStatus(terms,config,state,now);
  const rows=products.map(p=>{
    const skip=reason=>({slug:p.slug,reason});
    if(status!=='observed')return skip(status);
    if(p.affiliate!==true || p.switchBotDirect!==true || p.brand!=='SwitchBot' ||
       p.store!=='SwitchBot' || p.currency!=='USD' || !cents(p.price) ||
       !fresh(p,now,config.maxOfferHours) ||
       !isSwitchBotDestination(p.slug,p.sourceUrl,p.url,true) ||
       p.url.split('?')[0]!==state.cjAccount.productLinks.base ||
       products.filter(other=>other.slug===p.slug).length!==1)return skip('unverified_offer');
    const refs=state.market?.references?.filter(r=>r.storeId==='switchbot' && r.url===p.sourceUrl);
    const r=refs?.[0];
    if(refs?.length!==1 || !(r.directCheck===true || (r.cjFeed===true && terms.origin==='https://programs.api.cj.com')) || r.available!==true || r.price!==p.price ||
       r.observedAt!==p.observedAt || !fresh(r,now,config.maxOfferHours))return skip('unverified_stock');
    const matches=terms.variants.filter(v=>v?.slug===p.slug || v?.sku===r.sku || v?.variantId===r.variantId);
    const v=matches[0];
    if(matches.length!==1 || v.slug!==p.slug || v.sku!==r.sku || v.variantId!==r.variantId ||
       typeof v.sku!=='string' || !v.sku || !Number.isSafeInteger(v.variantId) ||
       v.variantId!==Number(new URL(p.sourceUrl).searchParams.get('variant')))return skip('variant_not_reviewed');
    const special=v.basis!=='base';
    const rule=special && terms.origin==='https://programs.api.cj.com' &&
      terms.lists?.find(l=>l.id===v.basis && ['56180','60802'].includes(l.id) && l.count>0 && proof(l.digest));
    const rate=special?rule?.bps:terms.baseBps;
    if(!Number.isInteger(rate)||rate<0||rate>10000||(special && rate!==v.bps))return skip('unconfirmed_list_membership');
    // An ordinal must never remain live after the terms expire. Keep the
    // original offer expiry and omit priority if it would outlast the review.
    if(Date.parse(p.validUntil)>Date.parse(terms.validUntil))return skip('review_expires_before_offer');
    const grossCents=Math.round(Math.round(p.price*100)*rate/10000);
    const eligible=grossCents>0 && grossCents>=Math.ceil(config.minCommissionUSD*100);
    return {slug:p.slug,priceUSD:p.price,grossUSD:grossCents/100,...(special?{rateBps:rate}:{}),
      validUntil:p.validUntil,reason:eligible?(special?'list_estimate':'base_estimate'):'below_floor'};
  });
  const eligible=r=>r.reason==='base_estimate'||r.reason==='list_estimate';
  const values=[...new Set(rows.filter(eligible).map(r=>r.grossUSD))].sort((a,b)=>a-b);
  for(const row of rows) if(eligible(row))row.salePriority=1+values.indexOf(row.grossUSD);
  return {generatedAt:new Date(now).toISOString(),status,rows};
}

export async function forRoomPreview(project,products,state,config,now) {
  const plain=products.map(p=>{const copy={...p};delete copy.salePriority;return copy;});
  try {
    const {rows}=roomSales(plain,await roomTerms(project),state,config,now);
    return plain.map((p,i)=>rows[i].salePriority?{...p,salePriority:rows[i].salePriority}:p);
  } catch {return plain;}
}

// Explicit private diagnostic. Serving a request never writes or refreshes data.
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url) && process.argv[2]==='--report') {
  const project=fileURLToPath(new URL('../../',import.meta.url));
  const now=new Date();
  const [config,state,registry,profiles,monitor]=await Promise.all([
    loadCommerceConfig(project),read(project,directory+'/state.json'),
    read(project,'data/commerce-market.json'),read(project,'data/market-preview.json'),readMonitor(project),
  ]);
  const terms=monitor===null?await roomTerms(project):monitor.terms;
  const store=await projectCJ(project,monitor,state,config,registry,profiles,now);
  const report=store.report;
  await writeLocal(resolve(project,directory,'room-sale-report.local.json'),{
    ...report,storeStatus:store.status,minCommissionUSD:config.minCommissionUSD,
    termsObservedAt:terms?.observedAt??null,reviewUntil:terms?.validUntil??null,
    basis:'Estimated gross USD per eligible sale using verified program terms. No earnings implied.',
    rows:[...report.rows].sort((a,b)=>(b.salePriority??0)-(a.salePriority??0)),
  });
  console.log('Private room report:',report.status,report.rows.filter(r=>r.salePriority).length,'ranked of',report.rows.length);
}

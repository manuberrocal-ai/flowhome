// Optional read-only job. Pass only eligible public profile IDs and expiry
// between jobs. Prices, commercial terms and search data stay on their runners.
import {appendFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {buildAffiliateUrl} from '../../src/lib/amazon.ts';
import {readProducts} from '../lib/content-utils.mjs';
import {amazonConfiguration,createAmazonClient} from '../lib/amazon-creators.mjs';
import {checkAmazon,shortlist} from './commercial-access.mjs';
import {publicFile} from './online-catalog.mjs';

const day=86400000;
const requireValid=x=>{if(!x)throw Error('invalid_pick_evidence');};
const safeProduct=p=>p?.catalogActive===true && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(p.slug) &&
  /^B[A-Z0-9]{9}$/.test(p.asin) && p.affiliateUrl===buildAffiliateUrl(p.asin);
const iso=x=>new Date(x).toISOString();
const pack=value=>Buffer.from(JSON.stringify(value)).toString('base64');
const unpack=raw=>{requireValid(raw && raw.length<=8192);return JSON.parse(Buffer.from(raw,'base64').toString('utf8'));};

// Only exact existing pages from selectUS's validated, closed US search window.
// Never override an excluded row, a negative signal or another seller's result.
export function eligibleTrials({scout,report,products,now}){
  const asOf=scout.asOf;
  requireValid(asOf===report.generatedAt && scout.from===asOf && Date.parse(asOf)<=+now && +now-Date.parse(asOf)<day);
  const items=[];
  for(const row of scout.ranked){
    const {slug,search,expiresAt}=row;
    if(!['monitor','explore'].includes(row.stage)||row.observation||!row.reasons?.length||
      row.reasons.some(r=>!['insufficient_evidence','earnings_unverified'].includes(r))||
      !Number.isSafeInteger(search?.clicks)||search.clicks<0||!Number.isSafeInteger(search.impressions)||
      search.impressions<search.clicks||!(search.clicks>=3||search.impressions>=100)||
      !(Date.parse(expiresAt)>+now)||report.evaluations.some(r=>r.slug===slug))continue;
    const matches=products.filter(p=>p.slug===slug);
    const p=matches[0];
    const reviews=report.catalogReview.filter(r=>r.slug===slug),review=reviews[0];
    if(matches.length!==1||!safeProduct(p)||reviews.length!==1||review.asin!==p.asin||
      review.held!==false||review.linkValid!==true||review.ambiguousStore!==false||
      products.filter(x=>x.asin===p.asin).length!==1)continue;
    items.push({slug,expiresAt:iso(Math.min(Date.parse(expiresAt),Date.parse(asOf)+day))});
  }
  return {asOf,items};
}

export async function extendPicks({base,candidates,products,client,terms,now}){
  const output=publicFile(base,now);
  requireValid(JSON.stringify(output)===JSON.stringify(base)&&output.asOf===candidates.asOf&&
    +now-Date.parse(base.asOf)<=20*60000&&Array.isArray(candidates.items)&&Array.isArray(terms));
  const byAsin=new Map();
  for(const {slug,expiresAt} of candidates.items){
    const matches=products.filter(p=>p.slug===slug),p=matches[0];
    requireValid(matches.length===1&&safeProduct(p)&&products.filter(x=>x.asin===p.asin).length===1&&
      !byAsin.has(p.asin)&&Date.parse(expiresAt)<=Date.parse(base.asOf)+day);
    if(output.items.some(x=>x.slug===slug||x.addition?.asin===p.asin)||Date.parse(expiresAt)<=+now)continue;
    // A read-only rate does not by itself authorize catalog use.
    const rules=terms.filter(t=>t.asin===p.asin);
    if(rules.length!==1||rules[0].allowCatalogSelection!==true||rules[0].slug!==slug||
      typeof rules[0].evidence!=='string'||!rules[0].evidence.trim())continue;
    byAsin.set(p.asin,{p,expiresAt});
  }
  if(!byAsin.size||output.items.length===3)return output;
  const checked=await checkAmazon(client,[...byAsin.values()].map(x=>x.p),now,terms);
  for(const trial of shortlist(checked.rows,now)){
    const {p,expiresAt}=byAsin.get(trial.product);
    output.items.push({slug:p.slug,expiresAt:iso(Math.min(Date.parse(trial.expires),Date.parse(expiresAt)))});
    if(output.items.length===3)break;
  }
  return publicFile(output,now);
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{
    const env=process.env;
    requireValid(env.GITHUB_REPOSITORY==='manuberrocal-ai/flowhome'&&env.GITHUB_REF==='refs/heads/main'&&
      env.FLOWHOME_DAILY_KILL_SWITCH!=='true'&&env.FLOWHOME_AMAZON_PICKS==='true'&&env.FLOWHOME_READ_AMAZON==='true');
    const {config}=amazonConfiguration(env);
    requireValid(config?.partnerTag==='flowhomedev-20'&&env.AMAZON_CREATORS_VERSION==='3.1');
    const terms=JSON.parse(env.AMAZON_US_VERIFIED_RULES);
    requireValid(Array.isArray(terms)&&terms.some(t=>t.allowCatalogSelection===true));
    const clean=await extendPicks({base:unpack(env.SNAPSHOT),candidates:unpack(env.CANDIDATES),terms,
      products:readProducts(fileURLToPath(new URL('../../',import.meta.url))),client:createAmazonClient(config),now:new Date()});
    console.log('Eligible US selections:',clean.items.length);
    await appendFile(env.GITHUB_OUTPUT,'snapshot='+pack(clean)+'\n');
  }catch{
    console.error('Unable to verify US trials. Publication stopped.');
    process.exitCode=1;
  }
}

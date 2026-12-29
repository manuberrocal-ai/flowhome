import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {activeTerms,readPrices} from '../lib/cj-live.mjs';
import {gaUsers,measuredWindow,perHundred,readSales,reconcile,reportingPeriod} from '../lib/cj-earnings.mjs';
import {journey} from '../lib/ga-journey.mjs';

const check=ok=>{if(!ok)throw Error('private_measurement_incomplete');};
const id=s=>typeof s==='string'&&/^[1-9]\d{0,17}$/.test(s);
const iso=s=>typeof s==='string'&&/^20\d\d-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(s)&&Number.isFinite(Date.parse(s));
const opaque=s=>typeof s==='string'&&/^[A-Za-z0-9+/=._-]{1,1500}$/.test(s);
const hosts={terms:'programs.api.cj.com/query',items:'graph.cj.com/publishers',sales:'commissions.api.cj.com/query',catalog:'ads.api.cj.com/query'};
const headers=token=>({Authorization:'Bearer '+token,'Content-Type':'application/json'});
const advertiser='5661292';
export function cjReader(cj,token,request=fetch) {
  const {websiteId:pid,publisherCompanyId:cid}=cj;
  check(id(pid)&&id(cid)&&token&&!/\s/.test(token));
  return async(op,a,b,c)=>{
    let query;
    if(op==='terms') {
      query='{publisher{contracts(publisherId:"'+cid+'",limit:100,filters:{advertiserId:"'+advertiser+'"})'+
        '{totalCount count resultList{startTime endTime status advertiserId programTerms{id actionTerms{actionTracker{id type} referralPeriod '+
        'performanceIncentives{currency} commissions{rank situation{id} itemList{id} promotionalProperties{id} isViewThrough rate{type value currency}}}}}}}}';
    } else if(op==='items'){
      check(['56180','60802'].includes(a)&&(b===undefined||opaque(b)));
      query='{itemList(itemListId:"'+a+'"){id items(pageSize:100'+(b?',page:'+JSON.stringify(b):'')+'){nextPage records{sku}}}}';
    } else if(op==='sales'){
      check(iso(a)&&iso(b)&&(c===undefined||id(c)));
      query='{publisherCommissions(forPublishers:["'+cid+'"],advertiserIds:["'+advertiser+'"],sincePostingDate:"'+a+'",beforePostingDate:"'+b+'"'+
        (c?',sinceCommissionId:"'+c+'"':'')+'){count payloadComplete maxCommissionId records{commissionId originalActionId original publisherId advertiserId websiteId aid shopperId '+
        'postingDate actionStatus actionType pubCommissionAmountUsd items{sku quantity}}}}';
    } else if(op==='catalog'){
      check(typeof a==='string'&&/^([1-9]|10)$/.test(a));
      query='{shoppingProducts(companyId:"'+cid+'",partnerIds:["'+advertiser+'"],partnerStatus:JOINED,currency:"USD",includeDeletedProducts:false,limit:100,offset:'+((Number(a)-1)*100)+')'+
        '{count totalCount resultList{advertiserId id title brand adId condition gtin expirationDate salePrice{amount currency} salePriceEffectiveDateStart salePriceEffectiveDateEnd link '+
        'linkCode(pid:"'+pid+'"){clickUrl} targetCountry availability isDeleted lastUpdated price{amount currency}}}}';
    } else throw Error('unknown_report');
    const res=await request('https://'+hosts[op],{method:'POST',redirect:'error',headers:headers(token),body:JSON.stringify({query}),signal:AbortSignal.timeout(20000)});
    check(res.ok);
    const json=await res.json();
    check(!json.errors?.length&&json.data);
    return json.data;
  };
}

export async function privateSummary(env,now,tracked,request=fetch) {
  const cj={publisherCompanyId:env.CJ_COMPANY_ID,websiteId:env.CJ_WEBSITE_ID};
  const client=cjReader(cj,env.CJ_REPORT_TOKEN,request);
  const full=reportingPeriod(now);
  const measured=measuredWindow(full,env.FLOWHOME_GA4_COVERAGE_FROM);
  const period=measured??full;
  const sales=reconcile(await readSales(client,period),cj,tracked);
  const terms=await activeTerms(client,tracked,{},now);
  const catalog=await readPrices(client,cj,tracked,now);
  const users=await gaUsers(period,env,request).catch(()=>null);
  const path=await journey(period,env,request).catch(()=>null);
  const prices=catalog.rows.map(r=>({variant:r.variantId,stock:r.stock,usd:r.price,asOf:r.observedAt,expires:r.validUntil}));
  return {schema:1,observedAt:now.toISOString(),expires:terms.validUntil,period,users:users?.count??null,
    coverage:!measured?'unknown':measured===full?'full':'initial',
    per100:measured?perHundred(sales,users,period):null,sales,journey:path,
    catalog:{total:catalog.total,current:catalog.current,latest:catalog.latest,prices},
    terms:{baseBps:terms.baseBps,days:terms.days,variants:terms.variants.map(t=>({variant:t.variantId,bps:t.bps}))}};
}

// Dedicated, unbound namespace only. No public catalog writer, artifact or general purpose key argument.
export async function runPrivate(env,now=new Date(),request=fetch) {
  const {CF_PRIVATE_ACCOUNT:account,CF_PRIVATE_KV:namespace,CF_PRIVATE_TOKEN:token}=env;
  check(env.FLOWHOME_PRIVATE_MEASUREMENT==='true'&&env.FLOWHOME_GA4_PROPERTY_ID==='543571866'&&
    env.FLOWHOME_GA4_ACCESS_TOKEN&&token&&!/\s/.test(token)&&[account,namespace].every(s=>typeof s==='string'&&/^[0-9a-f]{32}$/.test(s))&&
    account!==namespace&&namespace!==env.PUBLIC_OFFERS_NAMESPACE);
  const registry=JSON.parse(await readFile(new URL('../../data/commerce-market.json',import.meta.url),'utf8'));
  const tracked=registry.stores.find(s=>s.id==='switchbot').tracked;
  const summary=await privateSummary(env,now,tracked,request);
  const key='https://api.cloudflare.com/client/v4/accounts/'+account+'/storage/kv/namespaces/'+namespace+'/values/flowhome-private-v1';
  const put=await request(key+'?expiration_ttl=86400',{method:'PUT',headers:{...headers(token),'Content-Type':'application/octet-stream'},
    signal:AbortSignal.timeout(15000),redirect:'error',body:JSON.stringify(summary)});
  check(put.ok&&(await put.json()).success===true);
  check(summary.coverage!=='unknown'&&summary.users>0&&summary.journey?.sequences.direct&&summary.journey.sequences.studio&&!summary.sales.unassigned);
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{await runPrivate(process.env);console.log('Private refresh complete.');}
  catch{console.error('Incomplete private refresh. Check source access and private storage.');process.exitCode=1;}
}

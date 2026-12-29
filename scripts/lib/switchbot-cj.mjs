// Read-only CJ Product Feed. Registration, approval and tracking domains are
// independent of the public SwitchBot storefront and its recruiting page.
import { createHash } from 'node:crypto';

const endpoint='https://ads.api.cj.com/query';
const advertiser='5661292';
const direct='us.switch-bot.com';
const sourceId='switchbot-cj-us';
const store='SwitchBot';
const day=86400000;
const id=s=>typeof s==='string' && /^[1-9]\d{0,17}$/.test(s);
const value=s=>typeof s==='string' && s.trim().length>0 && s.length<=200 && !/[\p{Cc}<>]/u.test(s);
const validHost=s=>typeof s==='string' && /^(?:[a-z\d-]+\.)+[a-z]{2,15}$/.test(s) && !/(^|\.)(amazon|switch-bot)\./.test(s);
const when=s=>typeof s==='string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(s)?Date.parse(s):NaN;
const authorized=(c,now)=>c?.enabled===true && c.advertiserId===advertiser &&
  id(c.publisherCompanyId) && id(c.websiteId) && c.publisherCompanyId!==c.websiteId && value(c.rightsEvidence) && when(c.validUntil)>+now &&
  Array.isArray(c.approvedTrackingHosts) && c.approvedTrackingHosts.length>0 && c.approvedTrackingHosts.every(validHost);
const fingerprint=c=>createHash('sha256').update(JSON.stringify(c)).digest('hex');
const usd=p=>p?.currency==='USD' && ['number','string'].includes(typeof p.amount) &&
  /^(?:0|[1-9]\d{0,5})(?:\.\d{1,2}0*)?$/.test(String(p.amount)) && Number(p.amount)>0?Number(p.amount):null;
const invalid=()=>{throw new Error('invalid_cj_response');};

function landing(url) {
  if(typeof url!=='string' || /[\s\\]/.test(url)) return null;
  const u=new URL(url);
  const handle=u.pathname.match(/^\/products\/([a-z0-9-]+)\/?$/)?.[1];
  const v=u.searchParams.get('variant');
  if(u.origin!=='https://'+direct || u.username || u.password || u.hash || !handle || !id(v) ||
    u.searchParams.getAll('variant').length!==1 || [...u.searchParams.keys()].some(k=>k!=='variant' && !/^utm_\w+$/.test(k))) return null;
  return {handle,variantId:Number(v),url:'https://'+direct+'/products/'+handle+'?variant='+v};
}
function validClick(c,row) {
  try {
    if(typeof row.clickUrl!=='string' || row.clickUrl.length>4096 || /[\s\\]/.test(row.clickUrl)) return false;
    const click=new URL(row.clickUrl);
    const params=click.searchParams;
    return click.protocol==='https:' && !click.username && !click.password && !click.port && !click.hash &&
      c.approvedTrackingHosts.includes(click.hostname) && click.pathname==='/click-'+c.websiteId+'-'+row.adId &&
      id(row.adId) && params.getAll('url').length===1 && params.getAll('cjsku').length===1 &&
      [...params.keys()].every(k=>['url','cjsku'].includes(k)) && params.get('cjsku')===row.productId &&
      landing(params.get('url'))?.url===row.sourceUrl;
  } catch { return false; }
}
export function acceptProduct(p,c,now) {
  if (p?.advertiserId!==advertiser || p?.isDeleted!==false || p.targetCountry!=='US' ||
      !value(p.brand) || p.brand.toLowerCase()!=='switchbot' || !value(p.condition) || p.condition.toLowerCase()!=='new' ||
      !value(p.id) || !id(p.adId) || !value(p.title)) return null;
  const to=landing(p.link);
  if(!to || !Number.isSafeInteger(to.variantId)) return null;
  const updated=when(p.lastUpdated);
  let deadline=Math.min(updated+day,+now+day,when(c.validUntil));
  if(p.expirationDate!=null) deadline=Math.min(deadline,when(p.expirationDate));
  if(!(updated<=+now && deadline>+now)) return null;
  let price=usd(p.price);
  if(price===null) return null;
  if(p.salePrice!=null) {
    const start=when(p.salePriceEffectiveDateStart),end=when(p.salePriceEffectiveDateEnd);
    if(!(start<end)) return null;
    if(start>+now) deadline=Math.min(deadline,start);
    else if(+now<end) {
      const sale=usd(p.salePrice);
      if(!sale || sale>price) return null;
      price=sale; deadline=Math.min(deadline,end);
    }
  }
  const status=value(p.availability)?p.availability.toUpperCase().replace(/ /g,'_'):'';
  if(!['IN_STOCK','OUT_OF_STOCK','BACKORDER','PREORDER'].includes(status)) return null;
  if (p.gtin!=null && (typeof p.gtin!=='string' || !/^(?:\d{8}|\d{12,14})$/.test(p.gtin))) return null;
  const row={productId:p.id,adId:p.adId,title:p.title,handle:to.handle,variantId:to.variantId,
    sourceUrl:to.url,clickUrl:p.linkCode?.clickUrl,gtin:p.gtin==null?null:String(p.gtin),price,
    stock:status,available:status==='IN_STOCK',observedAt:new Date(updated).toISOString(),validUntil:new Date(deadline).toISOString()};
  return validClick(c,row)?row:null;
}

async function readPage(c,offset,token,fetcher,timeout) {
  // Only numeric, validated public IDs are inserted. No mutation, cookies or raw logs.
  const query='{shoppingProducts(companyId:"'+c.publisherCompanyId+'",partnerIds:["'+advertiser+
    '"],partnerStatus:JOINED,currency:"USD",includeDeletedProducts:false,limit:100,offset:'+offset+
    '){count totalCount resultList{advertiserId adId id title brand condition gtin targetCountry isDeleted lastUpdated expirationDate '+
    'availability price{amount currency} salePrice{amount currency} salePriceEffectiveDateStart salePriceEffectiveDateEnd '+
    'link linkCode(pid:"'+c.websiteId+'"){clickUrl}}}}';
  const res=await fetcher(endpoint,{method:'POST',redirect:'error',signal:AbortSignal.timeout(timeout),
    headers:{'Authorization':'Bearer '+token,'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify({query})});
  if([401,403,429].includes(res.status)) throw new Error('cj_http_'+res.status);
  if(!res.ok || Number(res.headers.get('content-length'))>2000000) invalid();
  const chunks=[]; let size=0;
  for await(const chunk of res.body) {
    size+=chunk.length;
    if(size>2000000) invalid();
    chunks.push(chunk);
  }
  const data=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  const page=data.data?.shoppingProducts;
  if (data.errors?.length || !Array.isArray(page?.resultList) || page.count!==page.resultList.length || page.count>100 ||
    !Number.isSafeInteger(page.totalCount) || page.totalCount<page.count+offset || page.totalCount>1000) invalid();
  return page;
}

export function cjAccess(c,now,env) {
  if(!c?.enabled) return 'disabled';
  if(!authorized(c,now) || env.FLOWHOME_CJ_SWITCHBOT_READ_APPROVED!=='true') return 'approval_required';
  return env.FLOWHOME_CJ_TOKEN?.trim() ? 'ready' : 'credentials_required';
}
export async function readSwitchBotCJ(c,now,env=process.env,fetcher=fetch,timeout=15000) {
  const empty=status=>({status,items:[],fetched:0});
  const access=cjAccess(c,now,env);
  if(access!=='ready') return empty(access);
  try {
    const items=[], seen=new Set(), productIds=new Set();
    let fetched=0, total;
    for(let i=0;i<10;i++) {
      const page=await readPage(c,fetched,env.FLOWHOME_CJ_TOKEN,fetcher,timeout);
      if(total!==undefined && total!==page.totalCount) invalid();
      total=page.totalCount; fetched+=page.count;
      for (const p of page.resultList) {
        // Repeated IDs (even rejected rows) could mask a gap between pages.
        if(value(p?.id)) {
          if(productIds.has(p.id)) invalid();
          productIds.add(p.id);
        }
        let parsed;
        try { parsed=acceptProduct(p,c,now); } catch { continue; }
        if(!parsed) continue;
        if(seen.has(parsed.variantId)) invalid();
        seen.add(parsed.variantId);
        items.push(parsed);
      }
      if (fetched===total) break;
      if(page.count===0) invalid();
    }
    if(fetched!==total) invalid();
    return {status:'received',fingerprint:fingerprint(c),observedAt:now.toISOString(),items,fetched,rejected:fetched-items.length};
  } catch(e) {
    return empty(['cj_http_401','cj_http_403','cj_http_429'].includes(e?.message) ? e.message : 'unavailable_or_invalid');
  }
}

// Cross-check exact packages only. A reviewed GTIN rule can follow a CJ SKU
// change without ever granting permission to another pack or a new model.
function verifiedGTIN(code) {
  if(typeof code!=='string' || !/^(?:\d{8}|\d{12,14})$/.test(code) || /^0+$/.test(code)) return false;
  return [...code].reverse().reduce((sum,d,i)=>sum+Number(d)*(i%2?3:1),0)%10===0;
}
export const sameCode=(a,b)=>verifiedGTIN(a) && verifiedGTIN(b) && a.padStart(14,'0')===b.padStart(14,'0');
const freshUntil=r=>Math.min(when(r.validUntil),when(r.observedAt)+day);
const active=(r,now)=>when(r.observedAt)<=+now && +now<freshUntil(r);

function reconcile(t,c,feed,refs,now) {
  const hold=reason=>({reason});
  if(!value(t?.slug) || !value(t.pack) || !value(t.sku) || !value(t.model) ||
    c.templates.filter(b=>b?.slug===t.slug || b?.variantId===t.variantId || b?.sku===t.sku).length!==1) return hold('ambiguous_template');
  const rows=feed.items.filter(r=>r?.variantId===t.variantId);
  if(!rows.length) return hold('no_feed_match');
  const [row]=rows;
  if(rows.length!==1 || !value(row.productId) || feed.items.filter(r=>r?.productId===row.productId).length!==1 ||
    row.handle!==t.handle || !validClick(c,row) || row.sourceUrl!=='https://'+direct+'/products/'+t.handle+'?variant='+t.variantId ||
    (row.gtin!=null && !sameCode(row.gtin,t.sku))) return hold('identity_conflict');
  if(!active(row,now) || usd({amount:row.price,currency:'USD'})!==row.price) return hold('invalid_or_expired');
  const matches=refs.filter(r=>r?.storeId==='switchbot' &&
    (r.variantId===t.variantId || r.sku===t.sku || r.catalogReference===t.slug));
  const [ref]=matches;
  if(matches.length!==1 || ref.directCheck!==true || ref.market!=='US' || ref.currency!=='USD' ||
    ref.variantId!==t.variantId || ref.catalogReference!==t.slug || ref.sku!==t.sku || ref.variant!==t.pack ||
    ref.handle!==t.handle || (ref.url!=null && ref.url!==row.sourceUrl) || !active(ref,now)) return hold('store_unconfirmed');
  if(!['IN_STOCK','OUT_OF_STOCK'].includes(row.stock)) return hold('not_immediate');
  if(ref.available!==row.available || row.available!==(row.stock==='IN_STOCK')) return hold('stock_conflict');
  if(row.available && ref.price!==row.price) return hold('price_conflict');
  const choices=c.approved.filter(a=>a?.slug===t.slug || a?.productId===row.productId);
  const [a]=choices;
  if(!choices.length) return {reason:'review_required',candidateId:row.productId,gtinMatch:sameCode(row.gtin,t.sku)};
  if(choices.length!==1 || a.slug!==t.slug || !value(a.editorialEvidence) || !(when(a.validUntil)>+now)) return hold('review_invalid');
  if(a.matchBy==='verified-gtin') {
    if(a.productId!=null || a.gtin!==t.sku || a.variantId!==t.variantId || a.pack!==t.pack ||
      !sameCode(row.gtin,t.sku) || feed.items.filter(r=>sameCode(r?.gtin,t.sku)).length!==1) return hold('identity_conflict');
  } else if(a.matchBy!=null || a.productId!==row.productId) return hold('identity_conflict');
  const validUntil=new Date(Math.min(freshUntil(row),freshUntil(ref),when(feed.observedAt)+day,
    when(a.validUntil),when(c.validUntil))).toISOString();
  return {reason:row.available?'matched':'out_of_stock',row,a,validUntil};
}

export function switchBotCatalog(state,c,now) {
  const result={offers:[],products:[],sources:[],checks:[],unavailable:[]};
  const feed=state.switchBotCJ;
  if(!authorized(c,now) || !Array.isArray(c.approved) || !Array.isArray(c.templates) ||
    !Array.isArray(feed?.items) || feed.status!=='received' || feed.fingerprint!==fingerprint(c) ||
    !(when(feed.observedAt)<=+now && +now<when(feed.observedAt)+day)) return result;
  result.sources.push({id:sourceId,kind:'cj-switchbot',rightsEvidence:c.rightsEvidence,validUntil:c.validUntil,
    hosts:[direct,'members.cj.com',...c.approvedTrackingHosts],scopes:['offers','commission']});
  for(const t of c.templates) {
    const {reason,row,a,validUntil,candidateId,gtinMatch}=reconcile(t,c,feed,state.market?.references??[],now);
    result.checks.push({slug:t?.slug,reason,...(candidateId?{candidateId,gtinMatch}:{})});
    if(!row) continue;
    const {slug,name,model,category,purpose,conditions}=t;
    const pack=value(t.packLabel)?t.packLabel:t.pack;
    if(!row.available) {
      result.unavailable.push({slug,model,pack,available:false,observedAt:row.observedAt,validUntil});
      continue;
    }
    const product={slug,name,brand:store,model,category,purpose,conditions,market:'US',role:a.role,
      editorialEvidence:a.editorialEvidence,editorialConfidence:a.editorialConfidence,editorialCostUSD:a.editorialCostUSD,
      validUntil:a.validUntil,stores:{[store]:{sku:t.sku,url:row.clickUrl}}};
    result.products.push(product);
    result.offers.push({sourceId,market:'US',store,sku:t.sku,brand:store,model,
      key:'US:switchbot:'+model.toLowerCase().trim().replace(/\s+/g,' '),currency:'USD',price:row.price,
      url:row.clickUrl,sourceUrl:row.sourceUrl,availability:'in-stock',observedAt:row.observedAt,validUntil,
      commissionSource:/^https:\/\/members\.cj\.com\/[^?#]+$/.test(c.commissionSource)?c.commissionSource:null,
      commissionRate:c.commissionRate,commissionValidUntil:c.commissionValidUntil,pack});
  }
  return result;
}

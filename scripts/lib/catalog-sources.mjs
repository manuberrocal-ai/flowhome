// Private product research. These records never enter offers, discovery scores or affiliate CTAs.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { digest } from './commerce-cycle-core.mjs';
import { allowsMarketRead, trackedReference, verifyStorefront } from './commerce-market.mjs';
import { validateCommercialLink } from '../maintenance/link-check.mjs';
import { approvedDestination, isSearchOnly } from '../../src/lib/amazon-options.ts';

const DAY=86400000;
const sites=new Map([
  ['www.irobot.com',['iRobot','brand','/en_US/']],
  ['www.philips-hue.com',['Philips Hue','brand','/en-us/p/']],
  ['us.govee.com',['Govee','variant','/products/']],
  ['www.staples.com',['Staples','delivery','/']],
  ['www.abt.com',['Abt','retailer','/']],
  ['www.pcnation.com',['PCNation','retailer','/']],
  ['centraldistributor.com',['Central Distributor','retailer','/tp-link/']],
  ['shop.ring.com',['Ring','shop','/products/']],
  ['shop.meross.com',['Meross','shop','/products/']],
  ['www.absoluteautomation.com',['Absolute Automation','shop','/products/']],
  ['store.google.com',['Google Store','price_only','/us/product/']],
  ['www.schlage.com',['Schlage','model_only','/en/home/products/']],
  ['us.aqara.com',['Aqara','index','/sitemap.xml']],
  ['us.arlo.com',['Arlo','index','/sitemap.xml']],
  ['www.eufy.com',['Eufy','index','/sitemap.xml']],
  ['us.roborock.com',['Roborock','index','/sitemap.xml']],
]);
const monitors=new Map([
  ['google-nest-hub-2nd-gen',['https://store.google.com/us/product/nest_hub_2nd_gen?hl=en-US']],
  ['schlage-encode-smart-wifi-deadbolt',['https://www.schlage.com/en/home/products/BE489WBCENFFF.html']],
  ['aqara-hub-m2',['https://us.aqara.com/sitemap.xml',/^(?:aqara-)?(?:smart-)?hub-m2$/]],
  ['arlo-essential-outdoor-camera',['https://us.arlo.com/sitemap.xml',/^(?:vmc2050(?:-100nas)?|essential-(?:outdoor-)?(?:camera-)?(?:hd-)?2nd-gen(?:-outdoor)?(?:-hd)?)$/]],
  ['ring-video-doorbell-wired',['https://shop.ring.com/sitemap.xml',/^(?:ring-)?video-doorbell-wired$/]],
  ['roborock-q5-plus',['https://us.roborock.com/sitemap.xml',/^(?:roborock-)?q5-plus(?:-robot-vacuum)?$/]],
  ['eufy-security-indoor-cam-c120',['https://www.eufy.com/sitemap.xml',/^(?:t8400(?:1w1)?|indoor-cam-(?:c120|2k))$/]]
]);
const isText=v=>typeof v==='string' && v.trim()===v && v.length>0 && v.length<180 && !/[<>\p{Cc}]/u.test(v);
const fail=code=>{throw Error(code);};
const single=(rows,error)=>rows.length===1?rows[0]:fail(error);
const keyFor=s=>digest(s);
const site=s=>sites.get(new URL(s.url).hostname);
const matches=(record,product)=>['asin','brand','model','slug'].every(k=>record[k]===product?.[k]);
function eligible(s,catalog) {
  const row=catalog.find(p=>p.slug===s.slug);
  // The manufacturer can still be monitored separately from the retired Amazon listing.
  return matches(s,row) && row.catalogActive!==false && (isSearchOnly(row)
    ? row.affiliateUrl===approvedDestination(row)
    : !validateCommercialLink(row.affiliateUrl).length && new URL(row.affiliateUrl).pathname.replace(/\/$/,'')==='/dp/'+s.asin) &&
    catalog.filter(p=>p.slug===s.slug || p.asin===s.asin).length===1;
}

export function validateSources(input) {
  if(input?.schemaVersion!==1 || !Array.isArray(input.records) || input.records.length>50) fail('source_registry_invalid');
  const urls=new Set(), identities=new Set();
  for (const s of input.records) {
    const u=new URL(s.url), entry=sites.get(u.hostname), id=s.identity;
    if(id?.monitor===true){
      if(!monitors.has(s.slug) || monitors.get(s.slug)[0]!==s.url || urls.has(s.url)) fail('monitor_invalid');
      urls.add(s.url);
      continue;
    }
    if (!entry || u.origin!=='https://'+u.hostname || s.url!==u.origin+u.pathname || !u.pathname.startsWith(entry[2])
      || !/^\/[\w./-]+$/.test(u.pathname) || urls.has(s.url) || !/^[a-z0-9-]+$/.test(s.slug) ||
      !/^[A-Z0-9]{10}$/.test(s.asin) || ![s.brand,s.model,s.pack].every(isText) || !isText(id?.sku??id?.gtin12)) fail('source_mapping_invalid');
    if (entry[1]==='shop') {
      if (!Number.isSafeInteger(id.variantId) || id.variantId<=0 || !isText(id.variant) || !isText(id.title)) fail('shop_variant_required');
    } else if (entry[1]!=='variant' && (!isText(id.brand) || !isText(id.mpn??id.gtin12))) fail('source_model_required');
    const identity=u.hostname+'|'+(id.sku??id.gtin12);
    if (identities.has(identity)) fail('duplicate_source_sku');
    urls.add(s.url);identities.add(identity);
  }
  if (!input.reviews || Object.values(input.reviews).some(t=>!isText(t))) fail('invalid_review_notes');
  return input;
}

export async function loadSources(project) {
  try { return validateSources(JSON.parse(await readFile(join(project,'data/catalog-sources.json'),'utf8'))); }
  catch(e){ if(e.code==='ENOENT')return null; throw e; }
}

function canonical(html,url) {
  const tags=[...html.matchAll(/<link\b[^>]*>/gi)].map(m=>m[0]).filter(t=>/\srel=["']canonical["']/i.test(t));
  const actual=single(tags,'canonical')?.match(/\shref=["']([^"']+)["']/i)?.[1];
  if (actual!==url) fail('canonical');
}
function products(html){
  const docs=[];
  for(const [,raw] of html.matchAll(/<script\b[^>]*\stype=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script\s*>/gi)){
    try { docs.push(...[JSON.parse(raw)].flat().flatMap(o=>o?.['@graph']??o)); } catch { fail('invalid_structured_data'); }
  }
  return docs.filter(o=>o?.['@type']==='Product' || o?.['@type']==='ProductGroup');
}
const attr=(obj,k)=>k==='brand'?obj.brand?.name??obj.brand:obj[k];
const numberPrice=n=>{
  if (!['number','string'].includes(typeof n) || !/^\d{1,6}(?:\.\d{1,2})?$/.test(String(n)) || !(Number(n)>0)) fail('invalid_amount');
  return Number(n);
};
function expiry(o,now) {
  let until=+now+DAY;
  if (o.priceValidUntil!=null) {
    const v=o.priceValidUntil;
    const time=Date.parse(v);
    if (typeof v!=='string' || !/^\d{4}-\d{2}-\d{2}$/.test(v) || !Number.isFinite(time) ||
        new Date(time).toISOString().slice(0,10)!==v || time<=+now) fail('expired_price');
    until=Math.min(until,time);
  }
  return new Date(until).toISOString();
}
function visibleText(html){
  return html.replace(/<(script|style|template|svg|noscript)\b[\s\S]*?<\/\1>/gi,' ').replace(/<[^>]*>/g,' ').replace(/&\w+;/g,' ').replace(/\s+/g,' ');
}
export function readProductOffer(s,html,now) {
  canonical(html,s.url);
  const [store,kind]=site(s);
  const docs=products(html);
  const hosts=new URL(s.url).hostname;
  const id=s.identity;
  if(kind==='shop') fail('shop_requires_variant');
  let list=docs.filter(o=>o['@type']==='Product');
  if (kind==='variant') {
    const group=single(docs.filter(o=>o['@type']==='ProductGroup' && o.url===s.url && attr(o,'brand')===s.brand),'product_group');
    if (!Array.isArray(group.hasVariant) || !group.hasVariant.length) fail('product_group');
    list=group.hasVariant.filter(o=>o?.sku===id.sku);
    if (!list.length) fail('variant_not_listed');
  }
  const p=single(list.filter(o=>(id.sku && o?.sku===id.sku) || (id.gtin12 && o?.gtin12===id.gtin12)),'identifier');
  if(!Object.keys(id).every(k=>attr(p,k)===id[k]) || !isText(p.name) || /\b(refurbished|renewed|used|pre-owned|open[- ]box)\b/i.test(p.name)) fail('model_mismatch');
  const offer=single([p.offers].flat(),'ambiguous_offer');
  if(offer?.['@type']!=='Offer' || offer.priceCurrency!=='USD' ||
    (offer.itemCondition!=null && !/^https?:\/\/schema.org\/NewCondition$/.test(offer.itemCondition)) ||
    (offer.sku!=null && offer.sku!==id.sku)) fail('offer_terms');
  if(kind==='variant'){
    if(offer.url!==p.url || !p.url?.startsWith(s.url+'?variant=') || !/^\d+$/.test(p.url.slice(s.url.length+9)) ||
      !/32\.8\s*ft/i.test(p.name) || offer.sku!==id.sku) fail('variant_url');
  }else if ((p.url!=null && p.url!==s.url) || (offer.url!=null && new URL(offer.url,s.url).href!==s.url) || (!offer.url && !p.url)) fail('offer_url');
  if(hosts==='centraldistributor.com' && offer.shippingDetails?.shippingDestination?.addressCountry!=='US') fail('region');
  if((kind==='delivery' || store==='PCNation') && offer.seller?.name!==store) fail('seller');
  if(store==='Abt' && offer.seller?.['@id']!=='https://www.abt.com/#organization') fail('seller');
  if(!/^https?:\/\/schema.org\/(InStock|OutOfStock)$/.test(offer.availability)) fail('ambiguous_availability');
  const available=offer.availability.endsWith('/InStock');
  const price=numberPrice(offer.price);
  const text=visibleText(html);
  const amount='$'+price.toFixed(2);
  if (!text.includes(amount)) fail('visible_amount');
  if (kind==='delivery' && (!text.includes('Final price is '+amount) || /out of stock for delivery/i.test(text)===available)) fail('delivery_conflict');
  if (hosts==='centraldistributor.com' && (!text.includes(amount+' USD') || !text.includes('Availability: '+(available?'In Stock':'Out of Stock')))) fail('price_stock_conflict');
  if (store==='PCNation' && !text.includes('MFG# '+id.mpn+' '+(available?'In Stock':'Out of Stock')+' '+amount)) fail('price_stock_conflict');
  if (store==='Abt' && !text.includes('Your Price: '+amount)) fail('price_conflict');
  if (store==='Philips Hue' && !text.includes('Current price is '+amount)) fail('price_conflict');
  return {price,available,market:'US',validUntil:expiry(offer,now)};
}

export function readShopOffer(s,html,product,now){
  canonical(html,s.url);
  const host=new URL(s.url).hostname;
  const country=html.match(/\bShopify\.country\s*=\s*"([A-Z]{2})"/)?.[1];
  if (country==='US') verifyStorefront(html,s.url);
  else if (!country || !['shop.meross.com','www.absoluteautomation.com'].includes(host) ||
    !/\bShopify\.currency\s*=\s*\{\s*"active"\s*:\s*"USD"/.test(html) || !s.identity.sku.endsWith('US')) fail('region');
  if (product.title!==s.identity.title || product.currency && product.currency!=='USD') fail('model_mismatch');
  const t={...s.identity,handle:s.url.split('/').pop(),catalogReference:s.slug};
  const r=trackedReference({host,id:host,brand:s.brand},t,product,now);
  if(host!=='shop.ring.com'){
    const offers=products(html).flatMap(p=>[p,...(p.hasVariant??[])]).filter(p=>p.sku===t.sku)
      .map(p=>p.offers).filter(o=>o?.availability);
    const check=single(offers,'package_evidence');
    if(check.url!==r.url || check.priceCurrency!=='USD' || numberPrice(check.price)!==r.price ||
      !/^https?:\/\/schema.org\/(InStock|OutOfStock)$/.test(check.availability) ||
      check.availability.endsWith('/InStock')!==r.available) fail('price_stock_conflict');
  }
  return {price:r.price,available:r.available,market:country,validUntil:r.validUntil};
}

// Index matches are leads only. Never fetch arbitrary URLs from the sitemap.
function locations(xml){
  if (/<!DOCTYPE|<!ENTITY/i.test(xml) || !/<\/(?:urlset|sitemapindex)>\s*$/i.test(xml)) fail('index_unverified');
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/gi)].map(m=>m[1].replaceAll('&amp;','&'));
}
export async function checkMonitor(s,body,get,now){
  const [expected,pattern]=monitors.get(s.slug)??[];
  if (!expected || s.url!==expected) fail('monitor_invalid');
  const validUntil=new Date(+now+DAY).toISOString();
  if (s.slug==='google-nest-hub-2nd-gen'){
    canonical(body,s.url);
    const copy=visibleText(body);
    const amount=copy.match(/Nest Hub \(2nd gen\) Menu Nest Hub \(2nd gen\) \$(\d+\.\d\d) /i)?.[1];
    const second=copy.match(/Sleep Sensing \$(\d+\.\d\d) /i)?.[1];
    if(!amount || amount!==second) fail('price_conflict');
    return {status:'price_only',price:numberPrice(amount),validUntil};
  }
  if(s.slug==='schlage-encode-smart-wifi-deadbolt'){
    if(!body.includes('data-sku="BE489WB CEN 622"') || !body.includes('data-finish-name="Matte Black"')) fail('model_mismatch');
    const offer=products(body).some(p=>p.sku==='BE489WB CEN 622' && p.offers);
    return {status:offer?'review_candidate':'model_only',validUntil};
  }
  const origin=new URL(s.url).origin;
  const maps=locations(body).filter(url=>url.startsWith(origin+'/') &&
    (s.slug==='eufy-security-indoor-cam-c120'?url===origin+'/server-sitemap-index-products.xml':
      /^\/sitemap_products_\d+\.xml(?:\?from=\d+&to=\d+)?$/.test(url.slice(origin.length))));
  if(!maps.length || maps.length>3) fail('index_unverified');
  let checked=0;
  for(const url of maps){
    const xml=await get(url,'store-index');
    const paths=locations(xml).filter(u=>u.startsWith(origin+'/products/')).map(u=>u.slice(origin.length+10));
    checked+=paths.length;
    if(paths.some(p=>pattern.test(p))) return {status:'review_candidate',validUntil};
  }
  if(!checked) fail('index_unverified');
  return {status:'no_match',validUntil};
}

const codes=new Set(['policy','canonical','invalid_structured_data','product_group','variant_not_listed','identifier','model_mismatch','index_unverified',
  'old_store_response','feed_http_or_size','feed_too_large',
  'ambiguous_offer','offer_terms','variant_url','offer_url','seller','region','ambiguous_availability','invalid_amount','visible_amount',
  'delivery_conflict','price_stock_conflict','price_conflict','expired_price','package_evidence','variant_mismatch','catalog_mismatch']);
export async function collectSources(registry,catalog,config,now,fetcher,previous){
  const result={checkedAt:now.toISOString(),entries:[]};
  const groups=Map.groupBy(registry.records,s=>new URL(s.url).origin);
  const pending=[...groups.entries()];
  async function worker(){
    for(let group;(group=pending.shift());){
      const [origin,records]=group;
      const read=(url,kind)=>fetcher({url,kind},{...config,maxFeedBytes:kind==='store-index'?4200000:kind==='store-page'?3200000:kind==='store-policy'?180000:1000000});
      let policy;
      for(const s of records){
        const key=keyFor(s);
        try{
          if(!eligible(s,catalog)) fail('catalog_mismatch');
          policy??=read(origin+'/robots.txt','store-policy');
          const get=async(url,kind)=>{
            if(!allowsMarketRead(await policy,url))fail('policy');
            return read(url,kind);
          };
          const html=await get(s.url,s.url.endsWith('.xml')?'store-index':'store-page');
          if(s.identity.monitor===true){
            result.entries.push({key,...await checkMonitor(s,html,get,now)});
            continue;
          }
          const obs=site(s)[1]==='shop'?readShopOffer(s,html,JSON.parse(await get(s.url+'.js','store-json')),now):readProductOffer(s,html,now);
          const prev=previous?.entries?.find(r=>r.key===key && r.status==='observed' && r.market===obs.market);
          let change=null;
          if(prev && Date.parse(previous.checkedAt)<+now && +now-Date.parse(previous.checkedAt)<=2*DAY){
            if(prev.available!==obs.available)change=obs.available?'back':'sold_out';
            else if(obs.available && prev.price!==obs.price)change=prev.price<obs.price?'higher':'lower';
          }
          result.entries.push({key,status:'observed',...obs,change});
        }catch(e){
          const status=codes.has(e?.message)?e.message:'unavailable';
          result.entries.push({key,status,...(status==='variant_not_listed'?{validUntil:new Date(+now+DAY).toISOString()}:{})});
        }
      }
    }
  }
  await Promise.all([worker(),worker(),worker()]);
  return result;
}

export function sourceReport(registry,snapshot,catalog,now){
  if(!registry)return {rows:[],reviews:{},issues:[]};
  const rows=[],issues=[],checks=[];
  const checked=Date.parse(snapshot?.checkedAt);
  for(const s of registry.records){
    const record=snapshot?.entries?.find(r=>r.key===keyFor(s));
    const [store,kind]=site(s);
    let status=record?.status??'pending';
    if(!eligible(s,catalog)) status='catalog_mismatch';
    if(['price_only','model_only','review_candidate','no_match','variant_not_listed'].includes(status)){
      if(checked<=+now && +now<Date.parse(record.validUntil) && Date.parse(record.validUntil)<=checked+DAY &&
        (status!=='price_only' || (s.slug==='google-nest-hub-2nd-gen' && Number.isFinite(record.price) && record.price>0))){
        checks.push({slug:s.slug,status,store,url:s.url,observedAt:snapshot.checkedAt,validUntil:record.validUntil,
          ...(status==='price_only'?{price:record.price}:{})});
        continue;
      }
      status='expired';
    }
    if(status==='observed' && (s.identity.monitor || !(checked<=+now && +now<Date.parse(record.validUntil) && Date.parse(record.validUntil)<=checked+DAY &&
      typeof record.available==='boolean' && Number.isFinite(record.price) && record.price>0 && /^[A-Z]{2}$/.test(record.market)))) status='expired';
    if(status!=='observed') {
      if (status!=='pending') issues.push({slug:s.slug,source:store,reason:status});
      continue;
    }
    rows.push({slug:s.slug,store,kind,url:s.url,sku:s.identity.sku??s.identity.gtin12,variant:s.pack,market:record.market,
      price:record.price,available:record.available,change:record.change,observedAt:snapshot.checkedAt,validUntil:record.validUntil});
  }
  return {rows,checks,reviews:registry.reviews,issues};
}

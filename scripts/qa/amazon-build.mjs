import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readProducts } from '../lib/content-utils.mjs';
import { scanSourceCtas, validateCommercialLink, validateCtaContract } from '../maintenance/link-check.mjs';
import { buildAmazonCartUrl } from '../../src/lib/cart-store.js';
import {approvedDestination,isSearchOnly,modelSearchAllowed,nestReference,sellerOptions} from '../../src/lib/amazon-options.ts';

const liveTag='flowhomedev-20';

// Quiz buttons are generated after the build. Verify the embedded payload
// independently, before a visitor can navigate to any recommendation.
export function auditQuiz(html,catalog){
  const payload=html.match(/<script\b[^>]*\bid="quiz-catalog"[^>]*>([\s\S]*?)<\/script>/i)?.[1];
  assert.ok(payload,'Quiz product data missing');
  const rows=JSON.parse(payload);
  assert.ok(Array.isArray(rows) && rows.length>0,'Quiz product data empty');
  const seen=new Set();
  for(const p of rows){
    const url=approvedDestination(p);
    assert.ok(catalog.has(p.slug) && !seen.has(p.slug) && catalog.get(p.slug)===p.asin &&
      url && p.affiliateUrl===url && p.amazonUrl===url,'Wrong quiz destination');
    seen.add(p.slug);
  }
  assert.equal(seen.size,catalog.size,'Quiz missing active products');
  return seen.size;
}

export function auditPage(html,path,catalog){
  const seen=new Set();
  let buttons=0, transfers=0;
  const sources=[...html.matchAll(/<span\b[^>]*\sdata-amazon-reference="[A-Z0-9]{10}"[^>]*>/g)].length;
  for(const [opening] of html.matchAll(/<(?:a|button)\b[^>]*>/gi)){
    assert.ok(!/\/\/(?:amzn\.to|a\.co)\/+/i.test(opening),path+' opaque shopping link');
    if(!/\bdata-fh-amazon-cta\b|\bdata-cart-page-buy\b|\/\/(?:www\.)?amazon\.com\b/i.test(opening))continue;
    const [cta]=scanSourceCtas(opening,path);
    assert.ok(cta,path+' unreadable Amazon link');
    // Every product anchor, including one in a bibliography, must meet the same contract.
    const errors=validateCtaContract(cta,path);
    assert.equal(errors.length,0,path+' '+errors.map(x=>x.reason).join(', '));
    if(cta.hrefKind==='dynamic'){
      assert.ok(path==='cart/index.html' && /\bdata-cart-page-buy\b/.test(opening) &&
        opening.includes('aria-disabled="true"') && !/\shref\s*=/i.test(opening),path+' unexpected dynamic Amazon link');
      transfers++;
      continue;
    }
    const slug=opening.match(/\sdata-product-slug="([^"]+)"/)?.[1];
    const asin=catalog.get(slug);
    const model={slug,asin};
    const options=cta.placement==='model_options';
    const expected=options?sellerOptions(model)?.affiliateUrl:approvedDestination(model);
    assert.ok(asin && expected && cta.href===expected && new URL(cta.href).searchParams.get('tag')===liveTag,path+' wrong product or tag for '+slug);
    if(options || isSearchOnly(model)){
      assert.ok(modelSearchAllowed(cta.href,slug,cta.placement),path+' unauthorized search');
      if(options)assert.equal(path.replace(/^\//,'').replace(/\/$/,'/index.html'),'product/'+slug+'/index.html',path+' comparison outside model guide');
    }
    const marker=opening.match(/\sdata-asin="([^"]*)"/)?.[1];
    if(marker!==undefined)assert.equal(marker,asin,path+' ASIN mismatch');
    if(!options)seen.add(slug);
    buttons++;
  }
  return {seen,buttons,sources,transfers};
}

export async function auditBuild(dir,products){
  const catalog=new Map(products.map(p=>[p.slug,p.asin]));
  assert.ok(catalog.size>0 && catalog.size===products.length,'Empty or duplicated catalog');
  const result={store:liveTag,products:catalog.size,pages:0,buttons:0,sources:0,transfers:0};
  const remaining=new Set(catalog.keys());
  const active=new Map(products.filter(p=>p.catalogActive===true).map(p=>[p.slug,p.asin]));
  async function walk(folder,prefix=''){
    for(const entry of await readdir(folder,{withFileTypes:true})){
      const name=prefix+entry.name;
      const file=join(folder,entry.name);
      if(entry.isDirectory()){await walk(file,name+'/');continue;}
      if(!entry.isFile() || !/\.(?:html?|m?js|css|txt|xml|json|webmanifest)$/i.test(name))continue;
      const content=await readFile(file,'utf8');
      assert.ok(!content.includes('flowhome-20'),name+' contains the retired Amazon ID');
      assert.ok(!content.includes('/dp/'+nestReference) && !content.includes('/gp/product/'+nestReference),name+' retired product link');
      if(!name.endsWith('.html'))continue;
      result.pages++;
      if(name==='quiz/index.html')result.quizModels=auditQuiz(content,active);
      const report=auditPage(content,name,catalog);
      for(const k of ['buttons','sources','transfers'])result[k]+=report[k];
      const slug=name.match(/^product\/([^/]+)\/index\.html$/)?.[1];
      if(slug && report.seen.has(slug))remaining.delete(slug);
    }
  }
  await walk(dir);
  if(active.size)assert.equal(result.quizModels,active.size,'Missing quiz page');
  assert.equal(remaining.size,0,'Missing Amazon destinations for '+[...remaining].join(', '));
  assert.equal(result.transfers,1,'Expected a single disabled cart destination before selection');
  const cart=buildAmazonCartUrl([{asin:products.find(p=>!isSearchOnly(p)).asin}]);
  assert.deepEqual(validateCommercialLink(cart,'cart'),[]);
  assert.equal(new URL(cart).searchParams.get('AssociateTag'),liveTag);
  return result;
}

if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  console.log('Amazon US build verification',await auditBuild(resolve('dist'),readProducts()));
}

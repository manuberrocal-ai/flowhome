import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {digest} from '../scripts/lib/commerce-cycle-core.mjs';
import {variantLink} from '../src/lib/cj-switchbot-link.ts';
import {roomSales,forRoomPreview} from '../scripts/lib/room-sale.mjs';

// Synthetic observations only. Never load the owner's private data in CI.
const now=new Date('2026-01-01T00:30:00Z');
const stamp=h=>new Date(+now+h*3600000).toISOString();
const binding=digest('test-scope');
const base='https://www.tkqlhce.com/click-123456-15037301-1765904904000';
function fixture(){
  const config={localProductLinks:binding,switchBotCJ:{enabled:false,websiteId:'123456'},minCommissionUSD:1,maxOfferHours:24};
  const dates={observedAt:stamp(-.5),validUntil:stamp(22)};
  const prices=[30.25,85,12,85,998];
  const variants=prices.map((_,i)=>({slug:'switchbot-test-'+i,sku:'test-sku-'+i,variantId:i+10,basis:i===4?'unknown':'base'}));
  const terms={schemaVersion:1,network:'CJ',program:'switchbot-cj-us',status:'active',origin:'https://members.cj.com',binding,market:'US',currency:'USD',baseBps:500,...dates,variants};
  const references=variants.map(({slug,variantId,sku},i)=>({...dates,price:prices[i],url:'https://us.switch-bot.com/products/'+slug+'?variant='+variantId,
    variantId,sku,available:true,directCheck:true,storeId:'switchbot'}));
  const products=references.map((r,i)=>({...dates,price:r.price,currency:'USD',slug:variants[i].slug,affiliate:true,
    store:'SwitchBot',brand:'SwitchBot',switchBotDirect:true,sourceUrl:r.url,url:variantLink(base,r.url,r.variantId),featured:false}));
  const state={market:{references},cjAccount:{status:'joined',checkedAt:dates.observedAt,productLinks:{binding,status:'ready',base,...dates}}};
  return {config,state,terms,products};
}
const review=({config,state,terms,products},at=now)=>roomSales(products,terms,state,config,at);
test('USD per eligible sale uses the observed rate, rounds cents, ties fairly and skips unresolved exceptions',()=>{
  const data=fixture();
  const {rows}=review(data);
  assert.deepEqual(rows.map(r=>r.salePriority),[1,2,undefined,2,undefined]);
  assert.deepEqual(rows.map(r=>r.grossUSD),[1.51,4.25,0.6,4.25,undefined]);
  assert.equal(rows[2].reason,'below_floor');
  assert.equal(rows[4].reason,'unconfirmed_list_membership');
  assert.ok(data.products.every(p=>!p.featured && !Object.hasOwn(p,'salePriority')));
  data.terms.baseBps=200;
  assert.equal(review(data).rows[0].salePriority,undefined);
  assert.equal(review(data).rows[1].grossUSD,1.7);
});
test('expired, future, unrelated or invalid evidence never authorizes a priority',()=>{
  const invalid=[
    x=>{x.terms=null;},x=>{x.terms.baseBps=null;},x=>{x.terms.baseBps=0;},x=>{x.terms.baseBps=10001;},
    x=>{x.terms.observedAt=stamp(1);},x=>{x.terms.validUntil=stamp(24);},x=>{x.terms.validUntil=stamp(0);},
    x=>{x.terms.validUntil=stamp(1);},x=>{x.terms.binding=digest('other');},
    x=>{x.state.cjAccount.status='pending';},x=>{x.config.switchBotCJ.enabled=true;},
    x=>{x.config.switchBotCJ.websiteId='9999';},x=>{x.state.cjAccount.productLinks.validUntil=stamp(0);},
    x=>{x.terms.currency='EUR';},x=>{x.terms.origin='https://example.com';},
  ];
  for(const mutate of invalid){
    const data=fixture();mutate(data);
    assert.equal(review(data).rows.some(r=>r.salePriority||r.grossUSD),false,String(mutate));
  }
});
test('stale offers, unverified stock, variant and link mismatches keep the original offer without rank',()=>{
  for(const mutate of [
    x=>{x.products[0].affiliate=false;},x=>{x.products[0].price=300;},x=>{x.products[0].price=-1;},
    x=>{x.products[0].validUntil=stamp(0);},x=>{x.products[0].currency='ARS';},x=>{x.products[0].url=x.products[1].url;},
    x=>{x.state.market.references[0].available=false;},x=>{x.state.market.references[0].sku='unknown';},
    x=>{x.terms.variants[0].variantId+=500;},x=>{x.terms.variants.push(x.terms.variants[0]);},
    x=>{x.products.push(x.products[0]);},
  ]){
    const data=fixture();mutate(data);
    const {rows}=review(data);
    assert.equal(rows[0].salePriority,undefined,String(mutate));
    assert.ok(rows[1].salePriority);
  }
});
test('preview reads terms on each request and returns only ordinals with no change to links or public feature state',async t=>{
  const project=await mkdtemp(join(tmpdir(),'fh-room-priority-'));
  t.after(()=>rm(project,{recursive:true,force:true}));
  const dir=join(project,'reports','commerce');
  await mkdir(dir,{recursive:true});
  const {config,state,products,terms}=fixture();
  const projectOffers=()=>forRoomPreview(project,products,state,config,now);
  assert.deepEqual(await projectOffers(),products);
  const proof=JSON.stringify({...terms,variantDigest:digest(terms.variants)});
  const file='room-sale-evidence.local.json';
  await writeFile(join(dir,file),proof);
  const save=()=>writeFile(join(dir,'room-sale-terms.local.json'),JSON.stringify({...terms,sources:[{file,sha256:digest(proof)}]}));
  await save();
  const output=await projectOffers();
  assert.deepEqual(output[0],{...products[0],salePriority:1});
  assert.deepEqual(output[4],products[4]);
  assert.doesNotMatch(JSON.stringify(output),/grossUSD|binding|baseBps|sourceEvidence|affiliateRate/);
  terms.baseBps=1000;
  await save();
  assert.deepEqual(await projectOffers(),products);
  terms.baseBps=500;
  await save();
  await writeFile(join(dir,file),'{}');
  assert.deepEqual(await projectOffers(),products);
});

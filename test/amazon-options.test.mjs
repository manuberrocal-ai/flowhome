import test from 'node:test';
import assert from 'node:assert/strict';
import {readProducts} from '../scripts/lib/content-utils.mjs';
import {catalogCare,lookupIds,reviewDeals} from '../scripts/lib/catalog-care.mjs';
import {auditPage,auditQuiz} from '../scripts/qa/amazon-build.mjs';
import {validateCommercialLink} from '../scripts/maintenance/link-check.mjs';
import {approvedDestination,isSearchOnly,sellerOptions,modelSearchAllowed,nestReference} from '../src/lib/amazon-options.ts';
import {buildAffiliateUrl,buildCartUrl} from '../src/lib/amazon.ts';
import {buildAmazonCartUrl,canTransferAmazonAsin,completeAmazonSelection,normalizeCartItems} from '../src/lib/cart-store.js';
import {isNestDisplay} from '../src/lib/c120.ts';
import {getCommerceData} from '../src/lib/commerce-data.ts';
import {shoppingPlan} from '../src/lib/home-plans.ts';
import {readSetup} from '../src/lib/setup-plan.ts';

const products=readProducts(), nest=products.find(p=>p.slug==='google-nest-hub-2nd-gen');
const retired='https://www.amazon.com/dp/B08R8N3Q7C?tag=flowhomedev-20';
const expected='https://www.amazon.com/s?k=Google%20Nest%20Hub%202nd%20Gen%207%20inch%20smart%20display&tag=flowhomedev-20';
const index=new Map(products.map(p=>[p.slug,p.asin]));
const anchor=(p,url,placement)=>'<a data-product-slug="'+p.slug+'" data-fh-amazon-cta data-cta-position="'+placement+'" href="'+url.replaceAll('&','&amp;')+'" target="_blank" rel="nofollow sponsored noopener" referrerpolicy="strict-origin">Search Amazon</a>';

test('Only the documented display can replace its listing with a tagged seller search',()=>{
  assert.equal(nest.affiliateUrl,expected);
  assert.equal(isNestDisplay(nest),true);
  assert.deepEqual(products.filter(isSearchOnly),[nest]);
  assert.equal(approvedDestination({...nest,slug:'wrong'}),undefined);
  assert.equal(sellerOptions({...nest,asin:'B0CLBMVWK2'}),undefined);
  for(const p of products)assert.equal(approvedDestination(p),p.affiliateUrl);
  assert.ok(validateCommercialLink(expected).length);
  assert.ok(validateCommercialLink(retired).length);
  const audit=url=>auditPage(anchor(nest,url,'profile_first'),'product/'+nest.slug+'/index.html',index);
  assert.ok(audit(expected).seen.has(nest.slug));
  for(const url of [retired,expected.replace('Google','Other'),expected.replace('amazon.com','amazon.ca'),expected.replace('-20','-21'),
    expected+'&tag=flowhomedev-20',expected+'#buy',expected.replace('https:','http:')])assert.throws(()=>audit(url));
});

test('Alternative sellers are optional only on the matching product guide and cannot replace direct coverage',()=>{
  const others=products.filter(p=>!isSearchOnly(p)&&sellerOptions(p));
  assert.deepEqual(others.map(p=>p.slug).sort(),['ecobee-smart-thermostat-premium','switchbot-blind-tilt','wyze-bulb-color']);
  for(const p of others){
    const {affiliateUrl}=sellerOptions(p), path='product/'+p.slug+'/index.html';
    const html=anchor(p,affiliateUrl,'model_options');
    const result=auditPage(html,path,index);
    assert.equal(result.buttons,1);
    assert.equal(result.seen.size,0);
    assert.throws(()=>auditPage(html,'index.html',index));
    assert.throws(()=>auditPage(html.replace('model_options','profile_first'),path,index));
    assert.throws(()=>auditPage(html.replace('flowhomedev-20','wrong-20'),path,index));
    assert.equal(modelSearchAllowed(affiliateUrl,nest.slug,'model_options'),false);
    assert.equal(sellerOptions({...p,asin:nestReference}),undefined);
  }
});

test('The quiz rejects the retired listing in either destination field',()=>{
  const quiz=patch=>auditQuiz('<script id="quiz-catalog">'+JSON.stringify(products.map(p=>
    ({...p,amazonUrl:p.affiliateUrl,...(isSearchOnly(p)?patch:{})})))+'</script>',index);
  assert.equal(quiz({}),28);
  assert.throws(()=>quiz({amazonUrl:retired}));
  assert.throws(()=>quiz({affiliateUrl:retired}));
});

test('A display reference remains saved but never moves to Amazon with an optional accessory',()=>{
  const plug=products.find(p=>p.slug==='tp-link-kasa-smart-plug-mini');
  const selected=normalizeCartItems([nest,plug]);
  assert.equal(selected.length,2);
  assert.equal(selected[0].asin,nestReference);
  assert.equal(canTransferAmazonAsin(nestReference),false);
  assert.equal(buildAmazonCartUrl(selected),null);
  assert.equal(buildAffiliateUrl(nestReference),'');
  assert.equal(buildCartUrl([plug.asin,nestReference]),'');
  assert.deepEqual(validateCommercialLink(buildCartUrl([plug.asin])),[]);
  assert.equal(completeAmazonSelection(selected.map(item=>({...item,count:1}))),null);
  const state=readSetup({mode:'voice',room:'living',system:'google',pick:'nest',extras:['plug']});
  const plan=shoppingPlan(state,products);
  assert.equal(plan.cartHref,null);
  assert.deepEqual(plan.lines.map(row=>row.destination),[expected,plug.affiliateUrl]);
  assert.equal(shoppingPlan(state,[{...nest,affiliateUrl:retired},plug]).lines[0].destination,undefined);
});

test('Search results cannot substantiate an Amazon listing, a price, stock or a deal',()=>{
  const now=new Date('2026-12-29T08:40Z');
  assert.ok(!lookupIds(products).includes(nestReference));
  const care=catalog=>catalogCare({catalog,deals:[],views:[{slug:nest.slug}],market:{rows:[]},now,
    lookup:{checkedAt:now.toISOString(),results:{[nestReference]:'returned'}}}).catalogReview[0];
  const row=care([nest]);
  for(const affiliateUrl of [expected,retired]){
    const observed=getCommerceData({...nest,affiliateUrl,price:119,priceLastChecked:now.toISOString(),
      priceSource:'amazon-creators-api',availabilityLastChecked:now.toISOString(),availabilitySource:'amazon-creators-api',
      availabilityStatus:'in-stock'},now);
    assert.equal(observed.displayPrice,undefined);
    assert.equal(observed.isAvailabilityFresh,false);
  }
  assert.equal(row.linkValid,true);
  assert.equal(row.amazonIdentity,'seller_selection');
  assert.equal(row.amazonAvailability,'not_checked');
  assert.equal(row.currentRetailerOffer,false);
  assert.equal(care([nest,nest]).linkValid,false);
  assert.equal(care([{...nest,affiliateUrl:retired}]).linkValid,false);
  assert.equal(reviewDeals([{...nest,productSlug:nest.slug}],products,now)[0].linkValid,false);
});

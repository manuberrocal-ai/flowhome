import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {parse} from 'yaml';
import {buildAffiliateUrl} from '../src/lib/amazon.ts';
import {planOffer} from '../src/lib/plan-offer.ts';
import {wandResult} from '../src/pages/product/_buying-path.ts';

const load = slug => parse(readFileSync(new URL('../src/content/products/'+slug+'.yaml',import.meta.url),'utf8'));
const products = [
  ['blink-outdoor-4','battery'], ['tapo-c120-security-camera','cable'],
  ['tp-link-kasa-smart-plug-mini','plug'], ['wyze-bulb-color','bulb'],
  ['switchbot-blind-tilt','wand']
];

test('a shopping shortcut requires the documented device and exact tagged destination',()=>{
  for (const [slug,choice] of products) {
    const product = load(slug);
    assert.equal(planOffer(product),choice,slug);
    for (const change of [
      {model:'Another model'}, {catalogActive:false}, {compatibilityVerificationEnabled:true},
      {category:'smart-hub'}, {asin:'B000000000',affiliateUrl:buildAffiliateUrl('B000000000')},
      {affiliateUrl:product.affiliateUrl.split('?')[0]}, {affiliateUrl:product.affiliateUrl+'&ref=other'},
      {affiliateUrl:'https://www.amazon.com.example/'}]) {
      assert.equal(planOffer({...product,...change}),undefined,slug+' '+JSON.stringify(change));
    }
  }
});

test('a motor needs its US fitting instructions and cannot be replaced by its bridge',()=>{
  assert.equal(planOffer(load('switchbot-hub-2')),undefined);
  const motor=load('switchbot-blind-tilt');
  assert.equal(planOffer({...motor,installation:undefined}),undefined);
  for (const change of [{market:'GB'}, {model:'Other'}, {sources:motor.installation.sources.filter(s=>!s.url.includes('11696634725783'))}]) {
    assert.equal(planOffer({...motor,installation:{...motor.installation,...change}}),undefined);
  }
  for (const value of ['6.2','8,5','10.2','12']) assert.equal(wandResult(value),'listed');
  for (const value of ['','6.19','10.201','11','12.1','12x','0']) assert.notEqual(wandResult(value),'listed');
});

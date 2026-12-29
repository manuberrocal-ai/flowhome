import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parse} from 'yaml';
import test from 'node:test';
import {alexaChoice,alexaGuide} from '../src/lib/alexa-guide.ts';
import {buildAffiliateUrl} from '../src/lib/amazon.ts';

const load=path=>parse(readFileSync(new URL('../src/content/'+path+'.yaml',import.meta.url),'utf8'));
const products=load('best-of/best-alexa-smart-home-devices').productSlugs.map(slug=>load('products/'+slug));
test('Alexa guide keeps distinct entry points for six US setups even when reordered',()=>{
  const choices=products.map(alexaChoice);
  assert.deepEqual(choices.map(c=>c.id).sort(),['alexa-climate','alexa-door','alexa-lamp','alexa-porch','alexa-screen','alexa-voice']);
  assert.deepEqual(choices.filter(c=>c.echo).map(c=>c.slug).sort(),['echo-dot-5th-gen','echo-show-8-3rd-gen']);
  assert.equal(choices.find(c=>c.id==='alexa-porch').slug,'blink-outdoor-4');
  assert.equal(choices.find(c=>c.id==='alexa-door').slug,'ring-video-doorbell-wired');
  assert.match(alexaGuide.title,/Alexa Smart Home Devices/);
});
test('no Alexa shortcut for a different device, inactive offer, untagged link or missing US instructions',()=>{
  for(const p of products){
    for(const change of [{catalogActive:false},{slug:'other'},{model:'another generation'},
      {asin:'B000000000',affiliateUrl:buildAffiliateUrl('B000000000')},
      {affiliateUrl:p.affiliateUrl.split('?')[0]},{installation:undefined},
      {installation:{...p.installation,market:'GB'}}]){
      assert.equal(alexaChoice({...p,...change}),undefined,p.slug);
    }
  }
});

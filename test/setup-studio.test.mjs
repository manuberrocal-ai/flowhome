import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {parse} from 'yaml';
import {budget,devices,modes,planFor,readSetup} from '../src/lib/setup-plan.ts';

const items = raw => planFor(readSetup(raw)).items;
test('a nearby blind needs no extra hub and a compatible owned hub is not resold',()=>{
  for(const control of ['near','owned']) assert.deepEqual(items({control,fit:'wand'}),['blinds']);
  assert.deepEqual(items({control:'remote'}),['blinds','hub']);
  assert.match(planFor(readSetup({control:'remote'})).advice,/twist wand/);
});
test('exclude blind motor and hub together if the mechanism is unsuitable',()=>{
  for(const control of ['remote','owned','near']) {
    assert.deepEqual(items({control,fit:'other'}),[]);
    assert.deepEqual(items({control,fit:'other',mode:'movie'}),['bulb']);
  }
  assert.deepEqual(items({control:'remote',mode:'movie'}),['blinds','bulb','hub']);
});
test('light controls recommend a switch only for on/off and camera options name recording requirements',()=>{
  assert.deepEqual(items({mode:'lighting',lamp:'switch'}),['plug']);
  for(const lamp of ['dim','color']) assert.deepEqual(items({mode:'lighting',lamp}),['bulb']);
  assert.match(planFor(readSetup({mode:'camera'})).advice,/Sync Module/);
  assert.match(planFor(readSetup({mode:'camera',storage:'cloud'})).advice,/fees/);
});
test('stored preferences never supply hardware identities, URLs, or merchant data',()=>{
  const baseline=readSetup(null);
  for(const bad of [false,'url',{mode:'__proto__',fit:'invalid',brightness:-2,tilt:120,angle:0.1,cinema:'true',url:'other',price:1}])
    assert.deepEqual(readSetup(bad),baseline);
  for(const mode of modes) {
    const state=readSetup({mode,tilt:99,brightness:0,cinema:true,tone:'rose',lamp:'color'});
    assert.deepEqual(readSetup(JSON.parse(JSON.stringify(state))),state);
    assert.ok(planFor(state).items.length);
  }
});
test('the showroom only points to active entries with unique US model IDs',()=>{
  const asins=new Set();
  for(const slug of Object.values(devices)) {
    const p=parse(readFileSync('src/content/products/'+slug+'.yaml','utf8'));
    assert.equal(p.slug,slug);
    assert.ok(p.catalogActive && p.model && p.brand);
    assert.ok(!asins.has(p.asin));
    asins.add(p.asin);
  }
});
test('a partial price is not presented as the full cost and unknown is not zero',()=>{
  assert.equal(budget([0,-1,NaN,Infinity,undefined]),'Check prices on the product pages');
  assert.equal(budget([1.01,2.02,undefined]),'$3.03 subtotal · 2 of 3 priced');
  assert.equal(budget([10.20,10.10]),'$20.30 total before tax and shipping');
});

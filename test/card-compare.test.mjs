import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { parse } from 'yaml';
import { cardComparisons } from '../src/lib/card-compare.ts';
import { comparisonConfigs } from '../src/lib/comparison-content.ts';
import { c120Path } from '../src/lib/c120.ts';

const dir=new URL('../src/content/products/',import.meta.url);
const products=readdirSync(dir).filter(f=>f.endsWith('.yaml')).map(f=>parse(readFileSync(new URL(f,dir),'utf8')));
const models=cardComparisons(products);
const choices=slug=>models.get(slug)?.choices.map(c=>c.slug)??[];

test('both directions use published guide order and all links are internal',()=>{
  for(const {slugs} of comparisonConfigs){
    for(const first of slugs)for(const second of slugs){
      if(first===second)continue;
      const selected=models.get(first).choices.find(link=>link.slug===second);
      assert.equal(selected.href,'/compare/'+slugs.join('-vs-')+'/');
      if(slugs.length>2)assert.match(selected.label,/3-model/);
    }
  }
  for(const [key,model] of models){
    assert.equal(model.slug,key);
    assert.ok(model.use && model.check && model.alt && model.image.startsWith('/images/'));
    assert.equal(new Set(choices(key)).size,model.choices.length);
    for(const link of model.choices){
      assert.notEqual(link.slug,key);
      assert.ok(choices(link.slug).includes(key));
      assert.match(link.href,/^\/compare\//);
    }
  }
  assert.doesNotMatch(JSON.stringify([...models.values()]),/https?:|affiliateUrl|amazon\.com|\$[0-9]/);
});
test('C120 identity, capacity and placement stay attached to the right model',()=>{
  const tapo=models.get('tapo-c120-security-camera');
  const eufy=models.get('eufy-security-indoor-cam-c120');
  assert.match(tapo.use,/outside/);
  assert.match(tapo.check,/512 GB/);
  assert.match(eufy.use,/Indoor only/);
  assert.match(eufy.check,/128 GB/);
  assert.equal(tapo.choices[0].href,c120Path);
  assert.equal(eufy.choices[0].href,c120Path);
  for(const change of [{catalogActive:false},{model:'Different'},{asin:'B000000000'},{affiliateUrl:''},{installation:null},{decisionSummary:null}]){
    const altered=cardComparisons(products.map(p=>p.slug===tapo.slug?{...p,...change}:p));
    assert.ok(!altered.has(eufy.slug) && !altered.has(tapo.slug));
  }
});
test('model-specific differences remain actionable without making a performance claim',()=>{
  assert.match(models.get('roborock-q5-plus').use,/LiDAR/);
  assert.match(models.get('irobot-roomba-j7-plus').use,/PrecisionVision/);
  assert.match(models.get('echo-dot-5th-gen').use,/without adding a screen/);
  assert.match(models.get('echo-show-8-3rd-gen').use,/dedicated screen/);
  assert.ok(choices('echo-show-8-3rd-gen').includes('google-nest-hub-2nd-gen'));
  const choice=models.get('tp-link-kasa-smart-light-switch-hs200').choices[0];
  const pair=new URL(choice.href,'https://flowhome.dev');
  assert.equal(pair.searchParams.get('first'),'tp-link-kasa-smart-light-switch-hs200');
  assert.equal(pair.searchParams.get('second'),'tp-link-kasa-smart-dimmer-hs220');
  assert.equal(pair.hash,'#picker-heading');
});
test('no silent substitute on removals, duplicate sources, complementary devices or unknown hardware',()=>{
  const robot=products.find(p=>p.slug==='roborock-q5-plus');
  const room=products.find(p=>p.slug==='irobot-roomba-j7-plus');
  assert.equal(cardComparisons([robot,room,robot]).size,0);
  assert.equal(cardComparisons([robot,{...room,slug:'other-vacuum'}]).size,0);
  assert.equal(cardComparisons(products.filter(p=>p.slug!=='aqara-hub-m2')).has('switchbot-hub-2'),false);
  assert.equal(choices('switchbot-blind-tilt').length,0);
  assert.equal(choices('levoit-core-300s-air-purifier').length,0);
  assert.ok(!choices('switchbot-hub-2').includes('switchbot-blind-tilt'));
});

test('porch shoppers can compare each of the three verified outdoor models',()=>{
  const outdoor=['tapo-c120-security-camera','blink-outdoor-4','arlo-essential-outdoor-camera'];
  for(const item of outdoor){
    const peers=choices(item);
    assert.deepEqual(peers.filter(s=>outdoor.includes(s)).sort(),outdoor.filter(s=>s!==item).sort());
  }
  assert.deepEqual(choices('eufy-security-indoor-cam-c120'),['tapo-c120-security-camera']);
});

import {decisionRows,shortLabel} from '../src/lib/decision-facts.ts';
test('the two comparison surfaces share three aligned, reversible checks per pair',()=>{
  let count=0;
  for(const [first,model] of models){
    assert.ok(shortLabel(first,''));
    for(const {slug:second} of model.choices){
      const rows=decisionRows(first,second);
      assert.equal(rows.length,3,first+' vs '+second);
      assert.equal(new Set(rows.map(r=>r.label)).size,3);
      for(const {values} of rows)assert.ok(values.every(Boolean));
      assert.deepEqual(rows.map(r=>({...r,values:[...r.values].reverse()})),decisionRows(second,first));
      count++;
    }
  }
  assert.equal(count,38);
  assert.deepEqual(decisionRows('tapo-c120-security-camera','roborock-q5-plus'),[]);
  assert.deepEqual(decisionRows('unknown','unknown'),[]);
});

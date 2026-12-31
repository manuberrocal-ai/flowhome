import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { parse } from 'yaml';
import { cameraFeatures, cameraFit, showRecordingOptions } from '../src/lib/camera-intent.ts';
import { matchesCatalogQuery, recoveryQueries, cameraQuery, catalogDecision } from '../src/lib/catalog-filter.js';
import { needForProduct, readPower, writeNeed } from '../src/lib/catalog-needs.ts';

const dir = new URL('../src/content/products/',import.meta.url);
const products = readdirSync(dir).filter(f=>f.endsWith('.yaml')).map(f=>parse(readFileSync(new URL(f,dir),'utf8'))).filter(p=>p.catalogActive);
const index = products.map(({category,model,slug,asin,name,brand},i)=>({category,model,slug,asin,name,brand,cameraFit:cameraFit(products[i])}));
const matched = (q,items=index) => items.filter(p=>matchesCatalogQuery(p,q)).map(cameraFit).sort();

test('both indexes find the same outdoor cameras while preserving model and power restrictions',()=>{
  for (const q of ['outdoor camera','outdoor security cams','watch the porch','camera for my front porch','outside cameras?','camera for the driveway']) {
    assert.deepEqual(matched(q),['arlo','blink','tapo'],q);
    assert.deepEqual(matched(q),matched(q,products));
  }
  assert.deepEqual(matched('battery powered outdoor camera'),['arlo','blink']);
  assert.deepEqual(matched('plug-in camera outside'),['tapo']);
  assert.deepEqual(matched('indoor camera'),['eufy','tapo']);
  for (const q of ['eufy outdoor camera','outdoor camera 8k','C120 battery','camera outdoors HomeKit','outdoor camera without subscription solar']) {
    assert.deepEqual(matched(q),[],q);
  }
  for (const p of index) assert.ok(matchesCatalogQuery(p,p.name),p.slug);
});

test('subscription questions refer only to hardware for local recording and keep other constraints',()=>{
  for (const q of ['camera without subscription','security camera without a subscription','camera no monthly fees','subscription-free cams','camera with local storage']) {
    assert.ok(cameraQuery(q).local);
    assert.deepEqual(matched(q),['blink','eufy','tapo'],q);
    assert.deepEqual(matched(q),matched(q,products));
  }
  assert.deepEqual(matched('outdoor camera without subscription'),['blink','tapo']);
  assert.deepEqual(matched('battery camera with local recording'),['blink']);
  assert.deepEqual(matched('Tapo C120 no subscription'),['tapo']);
  assert.deepEqual(matched('Arlo camera without subscription'),[]);
  const suggestions = recoveryQueries(index,'solar camera without subscription');
  assert.ok(suggestions.length>0 && suggestions.every(q=>q.includes('camera')&&matched(q).length));
  assert.deepEqual(recoveryQueries(index.filter(x=>!x.cameraFit),'camera without subscription'),[]);
  const choices = ['blink','tapo','eufy'].map(storageModel=>({dataset:{storageModel}}));
  const panel={querySelectorAll:()=>choices};
  showRecordingOptions(panel,['blink'],true);
  assert.deepEqual(choices.map(c=>c.hidden),[false,true,true]);
  showRecordingOptions(panel,[],true);
  assert.equal(panel.hidden,true);
  showRecordingOptions(panel,['tapo'],false);
  assert.equal(panel.hidden,true);
});

test('camera evidence and porch membership fail closed on identity or source changes',()=>{
  for (const p of products.filter(cameraFit)) {
    for (const broken of [{asin:'other'},{model:'other'},{installation:null},{decisionSummary:null},
      {installation:{...p.installation,sources:[]}},{decisionSummary:{...p.decisionSummary,sources:[]}}]) {
      const modified = {...p,...broken};
      assert.equal(cameraFit(modified),undefined);
      assert.equal(needForProduct(modified),undefined);
      assert.equal(matchesCatalogQuery(modified,'outdoor camera'),false);
      assert.equal(matchesCatalogQuery(modified,'camera without subscription'),false);
    }
    assert.equal(cameraFit({...index.find(item=>item.slug===p.slug),asin:'other'}),undefined);
  }
});

test('power only applies to porch and stays separate from setup, budget and campaign parameters',()=>{
  const initial='setup=light-setup&limit=50&utm_source=demo';
  const params=new URLSearchParams(initial);
  const porch=index.filter(p=>needForProduct(p)==='porch');
  for(const [choice,expected] of [['outlet',['tapo']],['battery',['arlo','blink']],['unsure',['arlo','blink','tapo']]]) {
    writeNeed(params,'porch',choice);
    assert.equal(readPower(params),choice);
    const eligible=porch.filter(p=>choice==='unsure'||cameraFeatures(p).power===choice);
    assert.deepEqual(eligible.map(cameraFit).sort(),expected);
    for (const product of eligible) {
      assert.deepEqual(catalogDecision({product},{query:'outdoor camera',limit:'50'}),['price']);
    }
  }
  writeNeed(params,'floors','battery');
  assert.ok(!params.has('power'));
  writeNeed(params,'');
  assert.equal(params.toString(),initial);
  for (const query of ['need=porch&power=unknown','need=lighting&power=battery','power=outlet']) {
    assert.equal(readPower(new URLSearchParams(query)),undefined);
  }
});

test('other task synonyms find relevant categories only',()=>{
  for (const [q,category] of [['vacuum floors','robot-vacuum'],['clean my floors','robot-vacuum'],['adjust climate','smart-thermostat'],['front door lock','smart-lock'],['tilt my blinds','smart-blinds'],['schedule a lamp','smart-plug']]) {
    const matches=index.filter(p=>matchesCatalogQuery(p,q));
    assert.ok(matches.length && matches.every(p=>p.category===category),q);
  }
  assert.ok(!index.some(p=>matchesCatalogQuery(p,'lift my blinds')));
});

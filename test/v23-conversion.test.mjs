import assert from 'node:assert/strict';
import test from 'node:test';
import { garage, garagePath } from '../src/lib/garage-fit.ts';
import { fitHold, readFit, writeFit, wandSlug } from '../src/lib/fit-memory.ts';
import { checkModel, canTransferModels } from '../src/lib/shopping-guard.ts';
import { savedSetup, rememberSetup } from '../src/lib/saved-setup.ts';
import { matchesCatalogQuery, recoveryQueries } from '../src/lib/catalog-filter.js';
import { decisionPath } from '../src/lib/catalog-feedback.js';

function browser(t) {
  const entries = new Map();
  const previous = new Map(['document','localStorage'].map(key => [key,Object.getOwnPropertyDescriptor(globalThis,key)]));
  const storage = {
    getItem: key => entries.get(key) ?? null,
    setItem: (key,value) => entries.set(key,value),
    removeItem: key => entries.delete(key)
  };
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:storage});
  Object.defineProperty(globalThis,'document',{configurable:true,value:new EventTarget()});
  t.after(()=>{
    for (const [key,descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis,key,descriptor);
      else Reflect.deleteProperty(globalThis,key);
    }
  });
  return entries;
}

test('a saved motor hold survives reads and blocks only that model, even without quiz limits', t=>{
  browser(t);
  const echo='echo-dot-5th-gen';
  for(const state of ['unclear','accessory']){
    writeFit(garage.slug,state);
    assert.equal(fitHold(garage.slug).path,garagePath);
    assert.equal(canTransferModels([garage.slug,echo]),false);
    assert.equal(canTransferModels([echo]),true);
    assert.equal(checkModel(garage.slug).blocked,true);
    writeFit(garage.slug,'anything');
    assert.equal(readFit(garage.slug),state);
  }
  for(const state of ['confirmed','direct','']){
    writeFit(garage.slug,state);
    assert.equal(canTransferModels([garage.slug,echo]),true);
  }
});
test('wand holds are independent of the motor and do not persist a measurement',t=>{
  const entries=browser(t);
  writeFit(wandSlug,'unlisted');
  writeFit(wandSlug,'11');
  assert.deepEqual([...entries.values()],['unlisted']);
  assert.equal(canTransferModels([wandSlug]),false);
  assert.equal(canTransferModels([garage.slug]),true);
  writeFit(wandSlug,'');
  assert.equal(canTransferModels([wandSlug]),true);
});
test('setup snapshots are opt-in, scoped, limited to chosen quiz fields, expirable and removable',t=>{
  browser(t);
  const params=new URLSearchParams('goal=comfort&space=lamp&rental=yes&echo=yes&ecosystem=alexa&budget=under150&installation=light-setup&extra=open&unknown=ignored&price=1');
  const now=12345678;
  assert.equal(savedSetup('a',now),undefined);
  assert.equal(rememberSetup('a',params,now),true);
  assert.equal(savedSetup('b',now),undefined);
  const href=savedSetup('a',now).href;
  assert.match(href,/^\/quiz\/\?/);
  assert.match(href,/space=lamp&rental=yes&echo=yes/);
  assert.match(href,/budget=under150/);
  assert.doesNotMatch(href,/ignored|price=/);
  params.set('budget','under99.99');
  assert.equal(rememberSetup('a',params,now),true);
  assert.ok(savedSetup('a',now).href.includes('budget=under99.99'));
  assert.ok(savedSetup('a',now).label.includes('$99.99'));
  params.set('budget','under99.999');
  assert.equal(rememberSetup('a',params,now),false);
  assert.ok(savedSetup('a',now).href.includes('budget=under99.99'));
  params.set('budget','under150');
  assert.equal(savedSetup('a',now+30*86400000),undefined);
  rememberSetup('a',params,now);
  rememberSetup('a');
  assert.equal(savedSetup('a',now),undefined);
});
test('a garage query can omit smart without discarding model or ecosystem constraints',()=>{
  const item={category:'garage-door-opener',name:'Meross MSG100 Garage Door Opener',slug:garage.slug};
  for(const q of ['garage door opener','smart garage door opener'])assert.equal(matchesCatalogQuery(item,q),true);
  assert.equal(matchesCatalogQuery(item,'smart garage door opener','smart-lock'),false);
  assert.equal(matchesCatalogQuery(item,'garage door opener for HomeKit'),false);
  assert.equal(matchesCatalogQuery(item,'LiftMaster'),false);
  assert.equal(decisionPath('LiftMaster')[2],garagePath);
  assert.equal(decisionPath('robot vacuum for pet hair')[2],'/best/best-robot-vacuums-for-smart-homes/#floor-check');
  assert.equal(decisionPath('Echo Pop')[0].includes('different model'),true);
  assert.equal(decisionPath('wireless outdoor camera'),undefined);
  assert.deepEqual(recoveryQueries([], 'wireless outdoor camera'),[]);
});

test('a floor decision blocks both dry models across surfaces but never blocks an unrelated item', t=>{
  browser(t);
  const pair=['roborock-q5-plus','irobot-roomba-j7-plus'];
  writeFit('floor-pair','mop');
  for(const slug of pair){
    assert.equal(checkModel(slug).blocked,true);
    assert.match(fitHold(slug).path,/#floor-check$/);
    assert.equal(canTransferModels(['echo-dot-5th-gen',slug]),false);
  }
  assert.equal(canTransferModels(['echo-dot-5th-gen']),true);
  writeFit('floor-pair','');
  assert.equal(canTransferModels(pair),true);
});

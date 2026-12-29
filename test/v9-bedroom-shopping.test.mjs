import {test} from 'node:test';
import assert from 'node:assert/strict';
import {budgetOption,needsFit,planFor,readSetup,readWindowLink} from '../src/lib/setup-plan.ts';

const plan=readSetup({fit:'wand',windows:2,measured:true,room:'office',control:'mini',ceiling:100});
const prices={blinds:69.99,mini:39,hub:69.99};

test('Voice control of Blind Tilt needs an explicit hub decision even after measuring',()=>{
  for(const system of ['alexa','google','apple']) for(const mode of ['blinds','movie']) {
    const local={...plan,system,mode,control:'near'};
    assert.ok(needsFit(local));
    assert.deepEqual(planFor(local).items,[]);
    assert.ok(planFor({...local,control:'remote'}).items.includes('hub'));
    assert.equal(planFor({...local,control:'owned'}).items.length,mode==='movie'?2:1);
    assert.equal(needsFit({...local,control:'mini'}),system==='apple');
  }
});

test('Fitting guide preserves a matching local selection and cannot transfer a confirmation',()=>{
  const draft={...plan,system:'google'};
  assert.deepEqual(readWindowLink('#studio-window-wand',draft),{...draft,measured:false});
  assert.equal(readWindowLink('#studio-window-wand-alexa',draft).system,'alexa');
  assert.equal(readWindowLink('#studio-window-wand-apple',draft).control,'near');
  assert.equal(readWindowLink('#studio-window-roller',draft).ceiling,0);
  assert.equal(readWindowLink('#studio-window-roller',draft).windows,1);
  assert.equal(readWindowLink('#studio-window-wand-google?measured=1'),null);
});

test('Affordable alternatives keep as many units as possible and make the tradeoff explicit',()=>{
  assert.deepEqual(budgetOption(plan,prices),{windows:1,control:'near',label:'Try 1 blind · Bluetooth only · $69.99'});
  assert.equal(budgetOption({...plan,ceiling:140},prices).windows,2);
  assert.equal(budgetOption({...plan,ceiling:109},prices).control,'mini');
  for(const system of ['alexa','google']) {
    assert.equal(budgetOption({...plan,system},prices),undefined);
    assert.equal(budgetOption({...plan,system,ceiling:109},prices).label,'Try 1 blind · $108.99');
  }
  assert.equal(budgetOption({...plan,control:'remote',system:'apple'},prices),undefined);
  assert.equal(budgetOption({...plan,control:'remote',system:'apple',ceiling:140},prices).control,'remote');
  const alexa={...plan,control:'remote',system:'alexa',ceiling:120};
  assert.equal(budgetOption(alexa,prices).label,'Try 1 blind · Hub Mini instead (no Matter) · $108.99');
  assert.equal(budgetOption(alexa,{...prices,mini:undefined}),undefined);
  assert.equal(budgetOption({...alexa,ceiling:179},prices).windows,2);
  assert.equal(budgetOption({...plan,fit:'curtain'},{curtain:89.99}).label,'Try 1 panel · $89.99');
});

test('A partial price, an invalid value or an incomplete measurement cannot trigger a budget suggestion',()=>{
  for(const mini of [undefined,0,Infinity,NaN,-20])
    assert.equal(budgetOption(plan,{...prices,mini}),undefined);
  assert.equal(budgetOption({...plan,measured:false},prices),undefined);
  assert.equal(budgetOption({...plan,mode:'movie'},prices),undefined);
  assert.equal(budgetOption({...plan,ceiling:40},prices),undefined);
  assert.equal(budgetOption({...plan,ceiling:180},prices),undefined);
});

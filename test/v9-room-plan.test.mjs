import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checkBudget, needsFit, needsBridge, planFor, publicPlanFragment, readPlanFragment, readSetup, readWindowLink} from '../src/lib/setup-plan.ts';
import {savedPlans, storeRoom, undoRoomChange, units} from '../src/lib/home-plans.ts';

test('A visitor must identify and confirm the mechanism before seeing a window offer',()=>{
  assert.ok(needsFit(readSetup({fit:'unknown',measured:true})));
  for(const fit of ['wand','roller','curtain']) {
    assert.ok(needsFit(readSetup({fit})));
    assert.ok(!needsFit(readSetup({fit,measured:true})));
  }
  assert.equal(needsFit(readSetup({mode:'camera'})),false);
  assert.deepEqual(planFor(readSetup({fit:'other'})).items,[]);
});

test('Only the three fitter destinations open a preselected bedroom window and none supply measurements',()=>{
  for(const fit of ['wand','roller','curtain']){
    const plan=readWindowLink('#studio-window-'+fit);
    assert.deepEqual([plan.mode,plan.room,plan.fit,plan.measured],['blinds','bedroom',fit,false]);
    assert.ok(needsFit(plan));
  }
  for(const invalid of ['#studio-blinds','#studio-window-roller?measured=1','#studio-window-other','#studio-window-wand.1']) assert.equal(readWindowLink(invalid),null);
});

test('Apple plans reject standard Hub Mini even with a stale selection',()=>{
  const stale={...readSetup({fit:'wand',measured:true,control:'mini'}),system:'apple'};
  assert.deepEqual(planFor(stale).items,[]);
  assert.equal(readSetup(stale).control,'near');
  for (const mode of ['blinds','movie']) {
    const pending=readSetup({...stale,mode});
    assert.ok(needsFit(pending));
    assert.ok(needsBridge(pending));
    assert.deepEqual(planFor(pending).items,[]);
    assert.equal(needsFit({...pending,control:'owned'}),false);
    assert.equal(needsFit({...pending,control:'remote'}),false);
  }
  assert.equal(needsBridge({...stale,mode:'lighting'}),false);
  assert.equal(needsBridge({...stale,fit:'curtain'}),false);
  assert.deepEqual(planFor(readSetup({...stale,control:'owned'})).items,['blinds']);
  assert.deepEqual(planFor(readSetup({...stale,control:'remote'})).items,['blinds','hub']);
});

test('Room links contain only bounded choices, never the personal budget or confirmed measurements',()=>{
  const setup=readSetup({fit:'curtain',room:'entry',windows:4,system:'google',measured:true,ceiling:299});
  const hash=publicPlanFragment(setup);
  assert.ok(!hash.includes('299'));
  assert.deepEqual(readPlanFragment(hash),{...setup,measured:false,ceiling:0});
  for(const invalid of [hash+'.extra',hash.replace('.4.','.9.'),hash.replace('entry','unknown'),hash.slice(0,-1),'#studio-blinds']) {
    assert.equal(readPlanFragment(invalid),null);
  }
});

test('An unknown basket is never within budget and a subtotal can already exceed the limit',()=>{
  assert.equal(checkBudget([undefined],70).status,'partial');
  assert.equal(checkBudget([69.99,undefined],70).status,'partial');
  assert.equal(checkBudget([69.99,69.99,39],179).status,'within');
  assert.match(checkBudget([69.99,69.99,39],170).message,/8\.98 over/);
  assert.match(checkBudget([69.99,undefined],60).message,/At least \$9\.99/);
});

test('Separate quantities survive saving and undo cannot overwrite a later edit',t=>{
  const db=new Map();
  const old=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:key=>db.get(key)??null,setItem:(key,value)=>db.set(key,value),removeItem:key=>db.delete(key),
  }});
  t.after(()=>{if(old)Object.defineProperty(globalThis,'localStorage',old);else delete globalThis.localStorage;});
  const before=readSetup({room:'bedroom',fit:'wand',measured:true,windows:2,control:'mini'});
  const after=readSetup({...before,windows:3});
  assert.ok(storeRoom('test',before));
  assert.ok(storeRoom('test',after));
  assert.ok(undoRoomChange('test',{before,after}));
  const [plan]=savedPlans('test');
  assert.equal(units('blinds',plan),2);
  assert.equal(units('mini',plan),1);
  assert.deepEqual(planFor(plan).items,['blinds','mini']);
  assert.ok(storeRoom('test',{...after,windows:5}));
  assert.equal(undoRoomChange('test',{before,after}),false);
  assert.equal(savedPlans('test')[0].windows,5);
});

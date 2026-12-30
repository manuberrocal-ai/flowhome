import test from 'node:test';
import assert from 'node:assert/strict';
import {checkTask,checkSavedTask,checkModel,carryTaskSystem} from '../src/lib/shopping-guard.ts';
import {saveLimits,readLimits} from '../src/lib/shopping-limits.ts';
import {changedPlan,copiedPlan,publishCopies,saveDraft,restoreDraft,restoreSource} from '../src/lib/transfer-draft.js';

const lighting={mode:'lighting',system:'apple',fit:'unknown',control:'near'};
const preferences={system:'apple',effort:'advanced',cap:0};
const bulb={slug:'wyze-bulb-color',systems:'google alexa',effort:'plug-and-play'};
const tilt={slug:'switchbot-blind-tilt',systems:'apple google alexa',effort:'light-setup'};
const hub={slug:'switchbot-hub-2',systems:'google alexa',effort:'light-setup'};

test('V22 direct and quiz selections require the same evidence in the studio and saved tasks',()=>{
  const direct=checkTask(lighting,[bulb]);
  assert.equal(direct.blocked,true);
  assert.match(direct.message,/Apple Home support is unverified/);
  assert.deepEqual(checkTask(lighting,[bulb],preferences),direct);
  assert.deepEqual(checkSavedTask(lighting,[bulb.slug]),direct);
  assert.equal(checkTask({...lighting,system:'google'},[bulb]).blocked,false);
  assert.equal(checkTask({...lighting,system:'google'},[bulb],preferences).blocked,true);
  assert.equal(checkTask({...lighting,system:'any'},[bulb],preferences).blocked,true);
  assert.equal(checkTask(lighting,[{...bulb,systems:'apple'}],{...preferences,cap:99.99}).blocked,false);
  assert.equal(checkTask(lighting,[{...bulb,systems:'apple',price:100}],{...preferences,cap:99.99}).blocked,true);
});

test('V22 bridge proof stays scoped to the remote Blind Tilt configuration',()=>{
  const task={...lighting,mode:'blinds',fit:'wand',control:'remote'};
  assert.equal(checkTask(task,[tilt,hub],preferences).blocked,false);
  for(const change of [{mode:'lighting'},{fit:'curtain'},{control:'owned'}]){
    assert.equal(checkTask({...task,...change},[tilt,hub]).blocked,true);
  }
  assert.equal(checkTask(task,[hub]).blocked,true);
  assert.equal(checkTask(task,[tilt,hub,bulb]).blocked,true);
  assert.equal(checkTask(task,[tilt,{...hub,price:102}],{...preferences,cap:100}).blocked,true);
});

test('V22 a product inherits the system without losing budget or installation choices',t=>{
  const cache=new Map();
  const previous=globalThis.sessionStorage;
  globalThis.sessionStorage={getItem:k=>cache.get(k),setItem:(k,v)=>cache.set(k,v),removeItem:k=>cache.delete(k)};
  t.after(()=>{if(previous)globalThis.sessionStorage=previous;else delete globalThis.sessionStorage;});
  saveLimits('a',{system:'any',effort:'light-setup',cap:125.50});
  assert.ok(carryTaskSystem('a','apple'));
  assert.deepEqual(readLimits('a'),{system:'apple',effort:'light-setup',cap:125.50});
  assert.equal(carryTaskSystem('a','google'),false);
  assert.equal(readLimits('a').system,'apple');
  assert.equal(readLimits('b'),undefined);
  assert.ok(carryTaskSystem('b','apple'));
  assert.deepEqual(readLimits('b'),preferences);
});

test('V22 holding a standalone hub does not prevent ordering a supported component of the wand plan',t=>{
  const previous=globalThis.document;
  const rows=[[hub.slug,null,hub.effort],[tilt.slug,tilt.systems,tilt.effort],[bulb.slug,bulb.systems,bulb.effort]];
  globalThis.document={querySelector:()=>({dataset:{shoppingEvidence:JSON.stringify(rows)}})};
  t.after(()=>{if(previous)globalThis.document=previous;else delete globalThis.document;});
  assert.equal(checkModel(hub.slug,preferences).blocked,true);
  assert.equal(checkModel(hub.slug,preferences,true).blocked,false);
  assert.equal(checkModel(bulb.slug,preferences,true).blocked,true);
});

test('V22 changing 2 + 1 to 1 detects stale quantities without replacing manual edits',t=>{
  const map=new Map();
  const previousWindow=globalThis.window,previousDocument=globalThis.document;
  globalThis.document=new EventTarget();
  globalThis.window={sessionStorage:{getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)}};
  t.after(()=>{
    if(previousWindow)globalThis.window=previousWindow;else delete globalThis.window;
    if(previousDocument)globalThis.document=previousDocument;else delete globalThis.document;
  });
  const rows=[{slug:tilt.slug,asin:'B012345678',count:2},{slug:hub.slug,asin:'B012345679',count:1}];
  const latest=[{...rows[0],count:1}];
  const id='bedroom-blinds';
  const source=copiedPlan(id,rows);
  const changed=()=>changedPlan('visitor',restoreSource('visitor'),rows);
  const publish=lines=>publishCopies('visitor',new Map([[id,lines]]));
  publish([...rows].reverse());
  saveDraft('visitor',rows,source);
  assert.deepEqual([...restoreDraft('visitor',rows).values()],[2,1]);
  assert.equal(changed(),undefined);
  publish(latest);
  assert.deepEqual([...changed().selection.values()],[1]);
  saveDraft('visitor',[{...rows[0],count:4}],source);
  assert.deepEqual([...restoreDraft('visitor',rows).values()],[4]);
  assert.deepEqual([...changed().selection.values()],[1]);
  assert.equal(changedPlan('another',source,rows).selection,null);
  assert.equal(changedPlan('visitor',source,[]).selection,null);
  assert.equal(restoreSource('another'),undefined);
  saveDraft('visitor',latest,changed().source);
  assert.equal(changed(),undefined);
  publish([]);
  assert.equal(changed().selection,null);
  saveDraft('visitor',latest);
  assert.equal(changed(),undefined);
  assert.deepEqual([...restoreDraft('visitor',rows).values()],[1]);
});

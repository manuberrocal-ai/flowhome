import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewedDraft,restoreDraft,saveDraft} from '../src/lib/transfer-draft.js';
const models=[{slug:'blind-tilt',asin:'B012345678'},{slug:'hub',asin:'B012345679'}];
const plan=models.map((item,i)=>({...item,count:2-i}));
test('A reviewable plan keeps per-model units, never silently drops a missing or held product',()=>{
  assert.deepEqual([...reviewedDraft(plan,models).values()],[2,1]);
  assert.equal(reviewedDraft(plan,models.slice(1)),null);
  assert.equal(reviewedDraft([plan[0],plan[0]],models),null);
  for(const count of [0,0.5,10,'2',NaN])assert.equal(reviewedDraft([{...plan[0],count}],models),null);
  assert.equal(reviewedDraft([{...plan[0],slug:'changed'}],models),null);
});
test('A transfer draft stays inside its tab and list namespace and fails closed on storage errors',()=>{
  const previous=globalThis.window;
  const map=new Map();
  try{
    globalThis.window={sessionStorage:{getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)}};
    assert.ok(saveDraft('anonymous',plan));
    assert.equal(restoreDraft('other',models),null);
    assert.equal(restoreDraft('anonymous',models).get(plan[0].asin),2);
    assert.ok(saveDraft('anonymous',[]));
    assert.equal(restoreDraft('anonymous',models),null);
    globalThis.window={};
    assert.equal(saveDraft('anonymous',plan),false);
    assert.equal(restoreDraft('anonymous',models),null);
  }finally{if(previous===undefined)delete globalThis.window;else globalThis.window=previous;}
});

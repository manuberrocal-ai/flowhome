import { test } from 'node:test';
import assert from 'node:assert/strict';
import { savedComparison } from '../src/lib/match-comparison.ts';
const options=[{matches:['a','b']},{matches:['b','c','d']}];
const items=(...slugs)=>slugs.map(slug=>({slug}));
test('no saved match keeps the editorial shelf and ignores stored destinations',()=>{
  assert.equal(savedComparison(options,[]),-1);
  assert.equal(savedComparison(options,[{slug:'unknown',url:'a',name:'a'},{slug:'A'}]),-1);
});
test('explicit saves choose the topic with most matching models, tie by editorial order',()=>{
  assert.equal(savedComparison(options,items('a','b')) ,0);
  assert.equal(savedComparison(options,items('a','a','a','c','d')),1);
  assert.equal(savedComparison(options,items('c','a')),0);
  assert.equal(savedComparison(options,items('d')),1);
});

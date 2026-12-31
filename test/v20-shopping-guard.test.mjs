import test from 'node:test';
import assert from 'node:assert/strict';
import { checkModel, checkSelection, canTransferModels } from '../src/lib/shopping-guard.ts';
import { bindQuizHandoff } from '../src/lib/shopping-limits-bar.ts';
import { limitsFromQuiz, readLimits } from '../src/lib/shopping-limits.ts';

const apple=limitsFromQuiz('apple',50,'plug-and-play');
const outdoor={slug:'blink-outdoor-4',brand:'Blink',model:'Blink Outdoor 4',systems:'alexa',effort:'light-setup'};
const alexa=limitsFromQuiz('alexa',50,'light-setup');

function globals(t, entries){
  for (const [key,value] of Object.entries(entries)){
    const previous=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(()=>{
      if(previous)Object.defineProperty(globalThis,key,previous);
      else delete globalThis[key];
    });
  }
}

test('review is required for unsupported or unverified criteria without claiming definitive incompatibility',()=>{
  assert.equal(checkSelection(undefined,outdoor).blocked,false);
  const result=checkSelection(apple,outdoor);
  assert.equal(result.blocked,true);
  assert.match(result.message,/Apple Home support is unverified/);
  assert.match(result.message,/more setup/);
  assert.equal(checkSelection({...apple,system:'alexa'},outdoor).blocked,true);
  assert.equal(checkSelection({...apple,effort:'advanced'},outdoor).blocked,true);
  assert.equal(checkSelection(alexa,outdoor).blocked,false);
  assert.match(checkSelection(alexa,outdoor).message,/Price unverified/);
});

test('only a matching live USD quote decides the per-item limit, never a legacy amount',()=>{
  const now=Date.parse('2026-12-20T00:00:00Z');
  const quote={...outdoor,price:55,currency:'USD',observedAt:new Date(now-1000).toISOString(),validUntil:new Date(now+1000).toISOString()};
  assert.equal(checkSelection(alexa,outdoor,quote,now).blocked,true);
  assert.deepEqual(checkSelection(alexa,outdoor,{...quote,price:50},now),{blocked:false,message:''});
  for(const change of [{slug:'different'},{model:'wrong'},{brand:'wrong'},{currency:'EUR'},{price:-1},{price:Infinity},{observedAt:quote.validUntil},{validUntil:new Date(now).toISOString()}]){
    const pending=checkSelection(alexa,outdoor,{...quote,...change},now);
    assert.equal(pending.blocked,false);
    assert.match(pending.message,/Price unverified/);
  }
});

test('unverified and mismatched models block a whole room transfer until the limits are edited',t=>{
  const rows=[[outdoor.slug,outdoor.systems,outdoor.effort,outdoor.brand,outdoor.model],['other','alexa apple','plug-and-play']];
  const marker={dataset:{shoppingEvidence:JSON.stringify(rows)}};
  globals(t,{document:{querySelector:()=>marker}});
  assert.equal(checkModel('other',apple).blocked,false);
  assert.equal(canTransferModels(['other',outdoor.slug],apple),false);
  assert.equal(canTransferModels(['other',outdoor.slug],alexa),true);
  assert.equal(canTransferModels(['other','unlisted'],alexa),false);
  assert.equal(canTransferModels(['other',''],alexa),false);
  assert.equal(canTransferModels([],alexa),false);
});

test('an explicit quiz handoff carries all limits to catalog, search and comparison without adding URL fields',t=>{
  class Link{closest(){return this;}}
  const events={},cache=new Map();
  const origin='http://127.0.0.1:4390';
  globals(t,{document:{addEventListener:(name,fn)=>events[name]=fn},Element:Link,location:{origin},sessionStorage:{
    setItem:(k,v)=>cache.set(k,v),getItem:k=>cache.get(k),removeItem:k=>cache.delete(k)
  }});
  bindQuizHandoff(()=> 'anonymous',()=>true,()=>apple,{});
  for(const pathname of ['/products/','/search/','/compare/blink-outdoor-4-vs-arlo-essential-outdoor-camera/']){
    cache.clear();
    const target=Object.assign(new Link(),{origin,pathname,hash:''});
    events.click({target,button:0});
    assert.deepEqual(readLimits('anonymous'),apple);
    assert.equal(target.pathname,pathname);
    assert.equal(target.referrerPolicy,'no-referrer');
  }
  cache.clear();
  events.click({target:Object.assign(new Link(),{origin:'https://example.org',pathname:'/products/'}),button:0});
  assert.equal(cache.size,0);
});

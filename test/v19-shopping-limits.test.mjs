import test from 'node:test';
import assert from 'node:assert/strict';
import {editLimits,checkLimits,describeLimits,limitsFromQuiz,readLimits,saveLimits} from '../src/lib/shopping-limits.ts';
import {readSetup,planFor,publicPlanFragment,needsFit} from '../src/lib/setup-plan.ts';
import {cameraKit} from '../src/lib/camera-kit.ts';
import {units} from '../src/lib/home-plans.ts';

const apple=limitsFromQuiz('apple',50,'plug-and-play');
const camera='#studio-camera';
function temporaryStore(t){
  const storage=new Map();
  const previous=Object.getOwnPropertyDescriptor(globalThis,'sessionStorage');
  Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:{
    setItem:(k,v)=>storage.set(k,v),getItem:k=>storage.get(k),removeItem:k=>storage.delete(k),
  }});
  t.after(()=>{
    if(previous)Object.defineProperty(globalThis,'sessionStorage',previous);
    else delete globalThis.sessionStorage;
  });
  return storage;
}

test('only explicit, validated constraints survive the handoff and only for the matching profile and demo',t=>{
  const store=temporaryStore(t);
  assert.equal(limitsFromQuiz('open',undefined,'advanced'),undefined);
  assert.equal(limitsFromQuiz('unknown',50,'advanced'),undefined);
  assert.equal(limitsFromQuiz('apple',-2,'advanced'),undefined);
  assert.equal(limitsFromQuiz('apple',50,'prototype'),undefined);
  assert.equal(saveLimits('a',apple,'#studio-camera?secret',300),false);
  assert.equal(saveLimits('a',{...apple,name:'never serialized'},camera,300),true);
  const record=JSON.parse([...store.values()][0]);
  assert.deepEqual(record,{...apple,target:camera,now:300});
  assert.equal(readLimits('b',camera,305),undefined);
  assert.equal(readLimits('a','#studio-lighting',305),undefined);
  assert.equal(readLimits('a','',305),undefined);
  assert.deepEqual(readLimits('a',camera,305),apple);
  assert.deepEqual(readLimits('a',undefined,305),apple);
  assert.equal(readLimits('a',camera,3600300),undefined);
  assert.equal(store.size,0);
  saveLimits('a',apple,camera,300);
  assert.equal(readLimits('a',camera,299),undefined);
  saveLimits('a',apple,camera,300);
  saveLimits('a');
  assert.equal(readLimits('a',camera,301),undefined);
});
test('storage failure and malformed data never become a less restrictive answer',t=>{
  const store=temporaryStore(t);
  saveLimits('a',apple,camera,300);
  const key=[...store.keys()][0];
  for(const raw of ['not JSON',null,JSON.stringify({...apple,target:camera,now:300,cap:'50'}),JSON.stringify({...apple,target:camera,now:300,system:'__proto__'})]){
    store.set(key,raw);
    assert.equal(readLimits('a',camera,305),undefined);
  }
  Object.defineProperty(globalThis,'sessionStorage',{configurable:true,get:()=>{throw new Error('blocked');}});
  assert.equal(saveLimits('a',apple,camera,300),false);
  assert.equal(readLimits('a',camera,301),undefined);
});
test('Apple Home plus a $50 item cap yields no camera, even when changing power or storage',()=>{
  assert.match(describeLimits(apple),/Apple Home · Up to \$50 per item/);
  for(const pick of ['camera','tapo'])for(const storage of ['local','cloud']){
    const plan=readSetup({mode:'camera',pick,system:apple.system,storage});
    assert.equal(plan.ceiling,0);
    assert.equal(needsFit(plan),true);
    assert.deepEqual(planFor(plan).items,[]);
    assert.match(cameraKit(plan).guidance,/Neither camera has verified Apple Home/);
    assert.ok(!publicPlanFragment(plan).includes('under50'));
  }
});
test('item cap is never multiplied by a quantity or mistaken for the room budget',()=>{
  const plan=readSetup({mode:'blinds',system:'apple',fit:'wand',windows:2,control:'remote',measured:true,ceiling:80});
  assert.equal(units('blinds',plan),2);
  assert.equal(units('hub',plan),1);
  const item={systems:'apple',effort:'plug-and-play',price:50};
  assert.deepEqual(checkLimits(apple,[item,item,item]),{blocked:false,message:''});
  assert.equal(checkLimits(apple,[item,{...item,price:50.01}]).blocked,true);
  assert.equal(checkLimits(apple,[{...item,systems:'alexa google'}]).blocked,true);
  assert.equal(checkLimits(apple,[{...item,effort:'light-setup'}]).blocked,true);
  assert.match(checkLimits(apple,[{...item,price:undefined}]).message,/Price unverified/);
  assert.equal(plan.ceiling,80);
});

test('editing away from a demo keeps its original target and cannot revive an expired one',t=>{
  temporaryStore(t);
  saveLimits('a',apple,camera,300);
  const changed={...apple,system:'alexa'};
  assert.equal(editLimits('a',changed,400),true);
  assert.deepEqual(readLimits('a',camera,401),changed);
  assert.equal(readLimits('a','#studio-lighting',402),undefined);
  editLimits('a',apple,4000000);
  assert.equal(readLimits('a',camera,4000001),undefined);
  assert.deepEqual(readLimits('a',undefined,4000001),apple);
});

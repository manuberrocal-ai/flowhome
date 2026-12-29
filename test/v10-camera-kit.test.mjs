import assert from 'node:assert/strict';
import test from 'node:test';
import {readProducts} from '../scripts/lib/content-utils.mjs';
import {cameraFits,cameraId,cameraKit,cameraLink,cameras,passCameraLimit,takeCameraLimit} from '../src/lib/camera-kit.ts';
import {roomRecords} from '../src/lib/room-index.ts';
import {readSetup,planFor,needsFit,publicPlanFragment,readPlanFragment,switchTask} from '../src/lib/setup-plan.ts';
import {shoppingPlan} from '../src/lib/home-plans.ts';
import {roomPreset,roomDestination} from '../src/lib/room-routes.ts';
import {documentedRole} from '../src/lib/buying-fit.ts';

const products=readProducts().filter(p=>p.catalogActive && p.category==='security-camera');
const known={camera:['B0B1N5HW22','blink-outdoor-4'],tapo:['B0CH45HPZT','tapo-c120-security-camera']};
test('each camera kit, ecosystem and storage combination agrees across quiz, setup, sharing and saved shopping',()=>{
  let allowed=0, blocked=0;
  for (const [pick,[asin,slug]] of Object.entries(known)) {
    const product=products.find(p=>p.slug===slug);
    assert.equal(cameraId(product),pick);
    assert.equal(product.asin,asin);
    assert.equal(cameraLink(product),roomDestination(slug));
    for(const system of ['any','alexa','google','apple'])for(const storage of ['cloud','local']){
      const eligible=system==='any'||system==='alexa'||(pick==='tapo'&&system==='google');
      const s=readSetup({mode:'camera',room:'entry',system,pick,storage,ceiling:150,angle:79});
      const kit=cameraKit(s);
      assert.equal(kit.fits,eligible);
      assert.equal(cameraFits(s),eligible);
      assert.equal(needsFit(s),!eligible);
      if(system!=='any')assert.equal(!!documentedRole(product,system),eligible);
      assert.equal(kit.id,pick);
      const shared=readPlanFragment(publicPlanFragment(s));
      assert.deepEqual(shared,{...s,ceiling:0});
      const link=cameraLink(product,system);
      const shopping=shoppingPlan(s,products);
      if(eligible){
        allowed++;
        assert.equal(roomPreset(link.slice(1)).pick,pick);
        assert.equal(roomPreset(link.slice(1)).system??'any',system);
        assert.deepEqual(planFor(s).items,[pick]);
        assert.equal(shopping.lines.length,1);
        assert.equal(shopping.lines[0].destination,'https://www.amazon.com/dp/'+asin+'?tag=flowhomedev-20');
        assert.match(kit.guidance,storage==='cloud'?/fees/:/microSD/);
        if(pick==='camera' && storage==='local')assert.match(kit.guidance,/Core cannot/);
        if(pick==='tapo')assert.match(kit.guidance,/adapter indoors/);
      }else{
        blocked++;
        assert.equal(link,'');
        assert.deepEqual(planFor(s).items,[]);
        assert.equal(shopping.lines.length,0);
        assert.equal(shopping.cartHref,null);
        const invalid=readSetup({...s,extras:['contact','sensor'],checked:true});
        assert.deepEqual(invalid.extras,[]);
        assert.equal(needsFit(invalid),true);
      }
    }
  }
  assert.equal(allowed,10);
  assert.equal(blocked,6);
});
test('earlier Blink plans stay on battery power until a shopper explicitly chooses the Tapo',()=>{
  const battery=readSetup({mode:'camera',room:'entry',system:'google',angle:29,ceiling:50});
  assert.equal(cameraKit(battery).id,'camera');
  assert.equal(needsFit(battery),true);
  const plug=readSetup({...battery,pick:'tapo',storage:'cloud'});
  const drafts=new Map();
  const away=switchTask(plug,'lighting',drafts);
  assert.deepEqual(switchTask(away,'camera',drafts),plug);
  assert.equal(needsFit(plug),false);
  assert.equal(cameraKit(plug).source,cameras.tapo.spec);
});
test('only known US models can create a camera preset, with no retailer or confirmation passed in the link',()=>{
  for(const p of Object.values(cameras)){
    for(const key of ['asin','slug','model'])assert.equal(cameraLink({...p,[key]:'other'}),'');
    assert.equal(cameraLink(p,'any?checked=true'),'');
    assert.equal(roomPreset(cameraLink(p,'alexa').slice(1)+'-external'),null);
  }
  assert.equal(roomPreset('#studio-model-outdoor-google'),null);
  assert.equal(roomPreset('#studio-model-outdoor-plug-apple'),null);
});
test('quiz limits apply once in the same tab and never travel through a link or another profile',()=>{
  const prior=Object.getOwnPropertyDescriptor(globalThis,'sessionStorage');
  let payload=null;
  const memory={setItem:(_,value)=>{payload=value;},getItem:()=>payload,removeItem:()=>{payload=null;}};
  const hash=cameraLink(cameras.tapo,'google').slice(1);
  Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:memory});
  try{
    for(const cap of [50,150]){
      passCameraLimit(hash,cap,'a',100);
      assert.equal(takeCameraLimit(hash,'a',101),cap);
      assert.equal(takeCameraLimit(hash,'a',101),0);
      for(const [target,space,at] of [[hash,'b',101],['#studio-model-outdoor','a',101],[hash,'a',60100],[hash,'a',99]]){
        passCameraLimit(hash,cap,'a',100);
        assert.equal(takeCameraLimit(target,space,at),0);
        assert.equal(takeCameraLimit(hash,'a',102),0);
      }
      const shared=publicPlanFragment(readSetup({...roomPreset(hash),ceiling:cap}));
      assert.equal(readPlanFragment(shared).ceiling,0);
    }
    passCameraLimit(hash,1000,'a',100);
    assert.equal(takeCameraLimit(hash,'a',103),0);
    payload='{';
    assert.equal(takeCameraLimit(hash,'a',103),0);
    Object.defineProperty(globalThis,'sessionStorage',{configurable:true,get(){throw Error('blocked');}});
    passCameraLimit(hash,150,'a',100);
    assert.equal(takeCameraLimit(hash,'a',103),0);
  }finally{
    if(prior)Object.defineProperty(globalThis,'sessionStorage',prior);
    else delete globalThis.sessionStorage;
  }
});
test('the header and cart only count known rooms once in the current browser namespace',()=>{
  const prior=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  const saved=JSON.stringify([{room:'entry',mode:'camera'},{room:'entry',mode:'lock'},
    {room:'office',mode:'air'},null,{room:'bad',mode:'lighting'},{room:'living',mode:'other'}]);
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:key=>key==='flowhome:rooms:v1:a'?saved:'{'}});
  try {
    assert.deepEqual(roomRecords('a').map(r=>r.room),['entry','office']);
    assert.deepEqual(roomRecords('b'),[]);
  }finally{
    if(prior)Object.defineProperty(globalThis,'localStorage',prior);
    else delete globalThis.localStorage;
  }
});

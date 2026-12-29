import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {choicesFor,extrasFor,prioritize,startingPick} from '../src/lib/room-choices.ts';
import {devices,modes,needsFit,planFor,publicPlanFragment,readPlanFragment,readSetup,sceneRoom,switchTask} from '../src/lib/setup-plan.ts';
import {accessories} from '../src/lib/home-plans.ts';
import {roomAction} from '../src/lib/room-motion.ts';
import {roomDestination,roomPreset} from '../src/lib/room-routes.ts';
import {neutralOfferPage} from '../src/lib/cj-switchbot-link.ts';

const rooms=JSON.parse(readFileSync('data/rooms.json','utf8'));
const all=new Set([...Object.keys(devices),...Object.keys(accessories)]);

test('each cleaning goal keeps its exact primary model and calls out a different buying constraint',()=>{
  for(const [pick,term] of [['vacuum',/LiDAR/],['robot',/cords/],['botVacuum',/sofa/]]){
    const setup=readSetup({mode:'cleaning',room:'living',pick});
    assert.equal(planFor(setup).items[0],pick);
    assert.match(planFor(setup).advice,term);
    assert.equal(needsFit(setup),true);
  }
});
test('product profiles and retailer choices reopen the specific device without granting physical fit',()=>{
  const catalog={...devices,...Object.fromEntries(Object.entries(accessories).map(([key,p])=>[key,p.slug]))};
  let count=0;
  for(const [id,slug] of Object.entries(catalog)) {
    const href=roomDestination(slug);
    if(!href.startsWith('/#studio-model-'))continue;
    assert.ok(neutralOfferPage(href));
    const preset=roomPreset(href.slice(1));
    const plan=readSetup(preset);
    assert.equal(planFor(plan).items[0],id);
    assert.ok(!plan.checked && !plan.measured && !plan.extras.length);
    assert.equal(roomPreset(href.slice(1)+'?checked=true'),null);
    count++;
  }
  assert.equal(count,18);
  assert.equal(roomDestination('unknown'),'');
});
test('all nine shortcuts lead to the advertised primary device even when another model pays more',()=>{
  for(const {items} of rooms)for(const item of items){
    const {mode,room}=roomAction(item);
    const state=readSetup({mode,room,measured:true,checked:true,fit:'wand'});
    assert.equal(room,sceneRoom[mode]);
    assert.equal(devices[planFor(state).items[0]],item.slug);
    assert.deepEqual(state.extras,[]);
  }
});

test('only valid current commissions can change the order of eligible options',()=>{
  const now=Date.parse('2026-01-01T00:00:00Z');
  const signal={price:5,currency:'USD',affiliate:true,salePriority:8,validUntil:new Date(now+1000).toISOString()};
  const choices=choicesFor(readSetup({mode:'air'}));
  const sorted=offer=>prioritize(choices,key=>key==='botAir'?offer:undefined,now).map(i=>i.id);
  assert.deepEqual(sorted(signal),['botAir','purifier']);
  for(const patch of [{salePriority:0},{salePriority:1.1},{salePriority:undefined,price:5000},{affiliate:false},
    {currency:'EUR'},{price:0},{price:Infinity},{validUntil:new Date(now).toISOString()}])
    assert.deepEqual(sorted({...signal,...patch}),['purifier','botAir']);
  const list=extrasFor(readSetup({mode:'air'}));
  const ordered=prioritize(list,id=>({...signal,price:id==='contact'?5:800,salePriority:id==='contact'?3:1}),now);
  assert.deepEqual(ordered.map(i=>i.id),['contact','meter']);
  assert.deepEqual(prioritize(list,()=>signal,now),list);
});

test('the first in-studio suggestion needs a current rank and an unconstrained new task',()=>{
  const now=Date.parse('2026-10-01T00:00:00Z');
  const resolve=id=>id==='botLock'?{price:119.99,currency:'USD',affiliate:true,salePriority:11,validUntil:new Date(now+1).toISOString()}:undefined;
  const state=readSetup({mode:'lock'});
  assert.equal(startingPick(state,resolve,now),'botLock');
  assert.equal(startingPick(state,resolve,now+1),null);
  assert.equal(startingPick(state,()=>undefined,now),null);
  for(const patch of [{system:'google'},{ceiling:80},{checked:true},{pick:'retrofit'},{extras:['sensor']}]){
    assert.equal(startingPick({...state,...patch},resolve,now),null);
  }
  assert.equal(planFor(state).items[0],'deadbolt');
});

test('every selectable option and optional item resolves to an active source and shares only bounded choices',()=>{
  let runs=0;
  for(const mode of modes)for(const system of ['any','apple','google','alexa'])for(const fit of ['wand','curtain','roller','other']) {
    const input={mode,system,fit,room:sceneRoom[mode],control:'remote',lamp:'switch',level:73,measured:true,checked:true,ceiling:8137};
    for(const pick of [null,...choicesFor(readSetup(input)).map(c=>c.id)]) {
      const extras=extrasFor(readSetup({...input,pick})).map(e=>e.id);
      const state=readSetup({...input,pick,extras:[...extras,...extras,'__proto__','url','swapped-sku']});
      const items=planFor(state).items;
      assert.equal(new Set(items).size,items.length);
      assert.ok(items.every(x=>all.has(x)));
      const hash=publicPlanFragment(state);
      assert.ok(!hash.includes('8137'));
      assert.deepEqual(readPlanFragment(hash),{...state,measured:false,checked:false,ceiling:0});
      assert.equal(readPlanFragment(hash+'.extra'),null);
      runs++;
    }
  }
  assert.ok(runs>=300);
});

test('a physical fit check cannot follow a shared link, a malformed device or an unrelated task',()=>{
  for(const mode of ['lock','doorbell','air','bedside','cleaning']){
    const state=readSetup({mode,checked:true});
    assert.equal(needsFit(state),false);
    assert.equal(needsFit(readPlanFragment(publicPlanFragment(state))),true);
    assert.equal(needsFit(readSetup({...state,pick:'unknown'})),true);
  }
  assert.equal(needsFit(readSetup({mode:'voice',system:'apple'})),true);
  assert.deepEqual(planFor(readSetup({mode:'voice',system:'google',pick:'speaker',extras:['bulb']})).items,['nest']);
  assert.deepEqual(readSetup({mode:'voice',extras:['bulb','plug']}).extras,['plug']);
  assert.deepEqual(readSetup({mode:'lock',pick:'botLock',system:'apple',extras:['touch','mini']}).extras,['touch']);
  assert.deepEqual(readSetup({mode:'lighting',lamp:'switch',system:'apple',pick:'botPlug',extras:['remoteButton']}).extras,[]);
});

test('switching tasks preserves personal choices without carrying purchases or budget across rooms',()=>{
  const drafts=new Map();
  const original=readSetup({mode:'lock',room:'entry',system:'alexa',pick:'botLock',extras:['touch'],checked:true,ceiling:180});
  const air=switchTask(original,'air',drafts);
  assert.deepEqual(air,readSetup({mode:'air',room:'bedroom',system:'alexa'}));
  const configured=readSetup({...air,pick:'botAir',checked:true,extras:['meter'],ceiling:250});
  const lock=switchTask(configured,'lock',drafts);
  assert.deepEqual(lock,original);
  assert.deepEqual(switchTask(lock,'air',drafts),configured);
  assert.deepEqual(switchTask(lock,'doorbell',drafts).extras,[]);
});

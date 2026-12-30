import assert from 'node:assert/strict';
import test from 'node:test';
import {readProducts} from '../scripts/lib/content-utils.mjs';
import {readSetup,publicPlanFragment,readPlanFragment,checkBudget,taskPrices,usesTapoCard} from '../src/lib/setup-plan.ts';
import {storeRoom,savedPlans,restoreRoom,undoRoomChange,taskPath,planFromHash,roomQuantities,shoppingPlan} from '../src/lib/home-plans.ts';
import {roomRecords,roomsKey} from '../src/lib/room-index.ts';

const products=readProducts().filter(p=>p.catalogActive);
const camera=readSetup({room:'entry',mode:'camera',pick:'tapo',storage:'local',ceiling:50,angle:63});
const lock=readSetup({room:'entry',mode:'lock',pick:'retrofit',checked:true,ceiling:160});
const lights=readSetup({room:'living',mode:'lighting',lamp:'color',checked:true});
const changed=readSetup({...camera,angle:49,ceiling:70,cardOwned:true});
function storage(t){
  const db=new Map();
  const old=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:key=>db.get(key)??null,setItem:(key,value)=>db.set(key,value),removeItem:key=>db.delete(key),
  }});
  t.after(()=>{if(old)Object.defineProperty(globalThis,'localStorage',old);else delete globalThis.localStorage;});
  return db;
}

test('V21 upgrades a legacy room on first explicit save, retaining the original camera, budget and user namespace',t=>{
  const db=storage(t);
  const key=roomsKey('a');
  db.set(key,JSON.stringify([{...camera,url:'https://invalid.example/',price:1},null,{room:'entry',mode:'lock'}]));
  assert.deepEqual(savedPlans('a'),[camera]);
  assert.deepEqual(planFromHash(savedPlans('a'),'#room-plan-entry'),camera);
  assert.ok(storeRoom('a',lock));
  assert.equal(roomRecords('a').length,2);
  assert.deepEqual(savedPlans('a'),[camera,lock]);
  assert.equal(db.get(key).includes('invalid.example'),false);
  assert.deepEqual(savedPlans('b'),[]);
  assert.equal(planFromHash(savedPlans('a'),'#room-plan-entry'),undefined);
  for(const plan of [camera,lock]){
    assert.deepEqual(planFromHash(savedPlans('a'),taskPath(plan).slice(1)),plan);
    assert.equal(planFromHash(savedPlans('a'),taskPath(plan).slice(1)+'-other'),undefined);
  }
  assert.equal(taskPath(camera),'/#room-plan-entry-camera');
  assert.equal(taskPath(lock),'/#room-plan-entry-lock');
});

test('V21 edits, removes and restores exactly one task even when a sibling in the same room changes',t=>{
  storage(t);
  for(const plan of [camera,lock,lights,changed])assert.ok(storeRoom('a',plan));
  assert.deepEqual(savedPlans('a'),[lights,changed,lock]);
  assert.equal(undoRoomChange('a',{before:lock,after:changed}),false);
  assert.equal(storeRoom('a',camera,true),false);
  assert.ok(undoRoomChange('a',{before:camera,after:changed}));
  assert.deepEqual(savedPlans('a'),[lights,camera,lock]);
  assert.ok(storeRoom('a',camera,true));
  assert.deepEqual(savedPlans('a'),[lights,lock]);
  assert.ok(restoreRoom('a',camera));
  assert.equal(restoreRoom('a',changed),false);
  assert.ok(undoRoomChange('a',{after:lock}));
  assert.deepEqual(savedPlans('a'),[lights,camera]);
  assert.ok(storeRoom('a',changed));
  assert.equal(undoRoomChange('a',{after:camera}),false);
  assert.deepEqual(savedPlans('a'),[lights,changed]);
});

test('V21 local clips count an unpriced card until owned and never include it in the Amazon units or public link',()=>{
  assert.equal(usesTapoCard(camera),true);
  assert.equal(checkBudget(taskPrices(camera,[39]),50).status,'partial');
  assert.equal(checkBudget(taskPrices(camera,[55]),50).status,'over');
  assert.equal(checkBudget(taskPrices(changed,[39]),50).status,'within');
  assert.equal(checkBudget(taskPrices(changed,[undefined]),50).status,'partial');
  const shared=readPlanFragment(publicPlanFragment(changed));
  assert.equal(shared.cardOwned,false);
  assert.equal(shared.ceiling,0);
  for(const raw of [{storage:'cloud'},{pick:'camera'},{mode:'lighting'},{system:'apple'},{pick:'bad'}]){
    const other=readSetup({...changed,...raw});
    assert.equal(usesTapoCard(other),false);
    assert.equal(other.cardOwned,false);
    assert.deepEqual(taskPrices(other,[39]),[39]);
  }
  assert.equal(shoppingPlan(camera,products).lines.length,1);
  assert.equal(shoppingPlan(camera,products).lines[0].count,1);
});

test('V21 only distinct, complete Amazon models in one room can be reviewed together',()=>{
  const together=roomQuantities([camera,lock],products);
  assert.deepEqual(together.map(row=>[row.slug,row.count]),[['tapo-c120-security-camera',1],['august-wifi-smart-lock',1]]);
  const blinds=readSetup({room:'bedroom',mode:'blinds',fit:'wand',measured:true,windows:2,control:'remote'});
  const bedroom=roomQuantities([blinds,readSetup({...camera,room:'bedroom'})],products);
  assert.deepEqual(bedroom.map(row=>row.count),[2,1,1]);
  for(const other of [camera,lights,{...lock,checked:false},{...lock,pick:'botLock'},readSetup({...lock,room:'office'})]){
    assert.deepEqual(roomQuantities([camera,other],products),[]);
  }
  assert.deepEqual(roomQuantities([camera],products),[]);
  assert.deepEqual(roomQuantities([camera,lock],products.filter(p=>p.slug!=='tapo-c120-security-camera')),[]);
  assert.deepEqual(roomQuantities([camera,lock],products.map(p=>({...p,affiliateUrl:'https://invalid.example/'}))),[]);
});

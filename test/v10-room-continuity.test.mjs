import assert from 'node:assert/strict';
import test from 'node:test';
import {readProducts} from '../scripts/lib/content-utils.mjs';
import {devices,readSetup,planFor,readWindowLink,switchTask,publicPlanFragment,readPlanFragment} from '../src/lib/setup-plan.ts';
import {roomPreset,roomDestination} from '../src/lib/room-routes.ts';
import {documentedRole} from '../src/lib/buying-fit.ts';
import {roomCard} from '../src/lib/room-card.ts';
import {quickRoom} from '../src/lib/room-purchase.ts';

const cases=[
 ['floor','vacuum'],['floor-alt','robot'],['floor-combo','botVacuum'],
 ['speaker','speaker'],['display','display'],['display-alt','nest'],
 ['outlet','plug'],['single-outlet','botPlug'],['lamp','bulb'],
 ['bedside-kit','hue'],['room-air','purifier'],['room-air-alt','botAir'],
 ['deadbolt','deadbolt'],['retrofit','retrofit'],['retrofit-alt','botLock'],
 ['wired','bell'],['outdoor','camera'],['outdoor-plug','tapo'],
 ['window-wand','blinds'],['window-roller','roller'],['window-curtain','curtain']
];
const products=readProducts().filter(p=>p.catalogActive);
const setup=key=>key.startsWith('window-')?readWindowLink('#studio-'+key):readSetup(roomPreset('#studio-model-'+key));
const listing=id=>{
  const p=products.find(p=>p.slug===devices[id]);
  return {href:p.affiliateUrl,slug:p.slug,asin:p.asin,systems:documentedRole(p)?.systems,
    validBudget:true,unavailable:false,alternative:false};
};

test('21 room links keep the main model in the photo, configuration and shared plan',()=>{
  for(const [key,id] of cases){
    const current=setup(key);
    const selected=roomCard(current);
    assert.equal(selected.primary,id,key);
    assert.equal(selected.profile,Object.hasOwn(devices,id),key);
    assert.equal(planFor(current).items[0],id,key);
    assert.equal(roomCard(readPlanFragment(publicPlanFragment(current))).primary,id,key);
    if(selected.profile){
      if(!key.startsWith('window-'))assert.equal(roomDestination(devices[id]),'/#studio-model-'+key);
    }else{
      assert.equal(selected.guide,'#studio');
      assert.equal(roomCard(readSetup({...current,checked:true,measured:true})).guide,'#studio-shopping');
    }
  }
});
test('no hidden fallback to a different offer when the selected system or covering has no match',()=>{
  for(const raw of [{mode:'voice',system:'apple'},{mode:'camera',pick:'camera',system:'google'},
    {mode:'blinds',fit:'other'},{mode:'blinds',fit:'wand',system:'alexa',control:'near'}]){
    const s=readSetup(raw);
    assert.equal(roomCard(s).blocked,true);
    assert.equal(roomCard(s).profile,false);
    assert.equal(roomCard(s).guide,'#studio');
    assert.equal(quickRoom(s,listing('speaker')),undefined);
  }
});
test('room drafts and extras cannot replace a primary model or send a kit to a single checkout',()=>{
  const drafts=new Map();
  const nest=readSetup({...setup('display-alt'),extras:['plug']});
  assert.deepEqual(planFor(nest).items,['nest','plug']);
  const air=switchTask(nest,'air',drafts);
  const restored=switchTask(air,'voice',drafts);
  assert.deepEqual(restored,nest);
  assert.equal(roomCard(restored).primary,'nest');
  assert.equal(quickRoom(restored,listing('nest')),undefined);
  const bulb=readSetup({mode:'bedside',pick:'bulb',checked:true});
  assert.match(roomCard(bulb).guide,/wyze-bulb-color/);
  assert.equal(quickRoom(bulb,listing('bulb')),'bulb');
});
test('one verified model only, respecting required checks and existing store choices',()=>{
  const immediate=[],after=[];
  for(const [key,id] of cases){
    const current=setup(key);
    const data=listing(Object.hasOwn(devices,id)?id:'speaker');
    if(quickRoom(current,data))immediate.push(id);
    const confirmed=readSetup({...current,checked:true,measured:true});
    const quick=quickRoom(confirmed,data);
    if(!quick)continue;
    assert.equal(quick,id);
    after.push(id);
    for(const change of [{unavailable:true},{alternative:true},{validBudget:false},{slug:'wrong'},
      {href:data.href+'&tag=extra'},{asin:'missing'},{href:''}]){
      assert.equal(quickRoom(confirmed,{...data,...change}),undefined);
    }
  }
  assert.deepEqual(immediate,['speaker','display','nest','bulb']);
  assert.deepEqual(after,['vacuum','robot','speaker','display','nest','plug','bulb','hue','purifier','deadbolt','retrofit','bell']);
  assert.equal(quickRoom(readSetup({...setup('floor-alt'),system:'google',checked:true}),listing('robot')),undefined);
  assert.equal(quickRoom(readSetup({...setup('floor'),system:'google',checked:true}),listing('vacuum')),'vacuum');
  assert.equal(quickRoom(readSetup({mode:'movie',fit:'other'}),listing('bulb')),undefined);
});

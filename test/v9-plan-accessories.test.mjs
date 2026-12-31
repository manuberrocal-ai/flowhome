import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {accessories,units,shoppingPlan,savedPlans,storeRoom,undoRoomChange} from '../src/lib/home-plans.ts';
import {checkBudget,devices,readSetup} from '../src/lib/setup-plan.ts';
import {publishOffers} from '../src/lib/local-offers.ts';
import {switchBotSlug} from '../src/lib/cj-switchbot-link.ts';

const data=file=>JSON.parse(readFileSync(new URL('../data/'+file+'.json',import.meta.url),'utf8'));
const registry=data('commerce-market').stores.find(s=>s.id==='switchbot');
const curated=data('commerce-cycle').switchBotCJ.templates;
const studies=data('market-preview').filter(p=>p.storeId==='switchbot');
const valid={
  mini:'switchbot-hub-mini',roller:'switchbot-roller-shade',curtain:'switchbot-curtain-3',
  botVacuum:'switchbot-k10-pro-combo',botAir:'switchbot-air-purifier',botLock:'switchbot-lock-pro',
  botPlug:'switchbot-plug-mini',keypad:'switchbot-keypad',touch:'switchbot-keypad-touch',
  sensor:'switchbot-motion-sensor',contact:'switchbot-contact-sensor',solar:'switchbot-solar-panel-3',
  meter:'switchbot-meter-pro',remoteButton:'switchbot-remote'
};

test('Each room accessory resolves its own registered catalog identity and exact US specifications page',()=>{
  const all=Object.values(accessories);
  assert.equal(new Set(all.map(item=>item.url)).size,all.length);
  for(const [key,slug] of Object.entries(valid)){
    const item=accessories[key];
    assert.equal(item.slug,slug);
    const matches=registry.tracked.filter(row=>row.catalogReference.replace(/^study-/,'')===slug);
    assert.equal(matches.length,1,slug);
    const [ref]=matches;
    assert.equal(item.slug,switchBotSlug(ref.handle,ref.variantId));
    assert.equal(item.url,'https://'+registry.host+'/products/'+ref.handle+'?variant='+ref.variantId);
    const template=curated.find(t=>t.slug===slug);
    if(template){
      assert.equal(template.variantId,ref.variantId);
      assert.equal(template.model,item.model);
      assert.equal(template.name,item.name);
    }else{
      assert.ok(studies.some(s=>s.handle===ref.handle && s.variantId===ref.variantId && s.sku===ref.sku && s.variant===ref.variant));
      assert.equal(item.model,item.name);
    }
  }
  assert.equal(new URL(accessories.keypad.url).pathname,new URL(accessories.touch.url).pathname);
  assert.notEqual(accessories.keypad.url,accessories.touch.url);
  assert.equal(accessories.keypad.name,'SwitchBot Keypad');
  assert.equal(accessories.touch.name,'SwitchBot Keypad Touch');
});

test('Only motors and their selected Curtain 3 solar panels scale with the number of windows',()=>{
  const state=readSetup({windows:8});
  for(const key of [...Object.keys(valid),'hub','blinds']){
    assert.equal(units(key,state),['blinds','curtain','roller'].includes(key)?8:1,key);
  }
  assert.equal(units('solar',readSetup({...state,fit:'curtain'})),8);
  assert.equal(units('solar',readSetup({...state,fit:'wand'})),1);
});

test('Room profiles continue to match active product listings with the expected US identity',()=>{
  for(const key of ['speaker','display','nest','hue','purifier','deadbolt','bell','robot','retrofit']){
    const slug=devices[key];
    const source=readFileSync(new URL('../src/content/products/'+slug+'.yaml',import.meta.url),'utf8');
    assert.match(source,/^catalogActive:\s+true$/m);
    const asin=/^asin:\s+([A-Z0-9]{10})$/m.exec(source)[1];
    if(key==='nest'){
      assert.equal(asin,'B08R8N3Q7C');
      assert.ok(source.includes('https://www.amazon.com/s?k=Google%20Nest%20Hub%202nd%20Gen%207%20inch%20smart%20display&tag=flowhomedev-20'));
      assert.ok(!source.includes('/dp/'+asin));
    }else assert.ok(source.includes('https://www.amazon.com/dp/'+asin+'?tag=flowhomedev-20'));
  }
});

test('Room edits, undo and reopening retain checked add-ons without duplicating or trusting seller data',t=>{
  const db=new Map();
  const old=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:key=>db.get(key)??null,setItem:(key,value)=>db.set(key,value),removeItem:key=>db.delete(key),
  }});
  t.after(()=>{if(old)Object.defineProperty(globalThis,'localStorage',old);else delete globalThis.localStorage;});
  const scenarios=[
    {mode:'lock',room:'entry',pick:'botLock',extras:['mini','touch']},
    {mode:'air',room:'bedroom',pick:'botAir',extras:['meter','contact']},
  ];
  for(const {extras,...base} of scenarios){
    const before=readSetup({...base,checked:true,extras:[...extras,extras[0],'unlisted']});
    assert.deepEqual(before.extras.toSorted(),extras.toSorted());
    const after=readSetup({...before,extras:[]});
    assert.ok(storeRoom('rooms',before));
    assert.ok(storeRoom('rooms',after));
    assert.ok(undoRoomChange('rooms',{before,after}));
    const reopened=savedPlans('rooms').find(s=>s.room===base.room);
    assert.deepEqual(reopened,before);
    const {lines,cartHref,prices}=shoppingPlan(reopened,[]);
    assert.deepEqual(lines.map(line=>[line.key,line.optional]),[[base.pick,false],...before.extras.map(id=>[id,true])]);
    assert.equal(lines[1].extra.kind,base.mode==='air'?'Separate device':'Accessory');
    assert.deepEqual(prices,[undefined,undefined,undefined]);
    assert.ok(lines.every(line=>!line.destination));
    assert.equal(cartHref,null);
  }
  assert.equal(savedPlans('rooms').length,2);
});

test('A separate sensor never disappears into an incomplete Amazon transfer',()=>{
  const source=readFileSync(new URL('../src/content/products/'+devices.blinds+'.yaml',import.meta.url),'utf8');
  const model={slug:devices.blinds,asin:/^asin:\s+([A-Z0-9]{10})$/m.exec(source)[1],
    affiliateUrl:/^affiliateUrl:\s+"([^"]+)"$/m.exec(source)[1]};
  const plan=readSetup({mode:'blinds',fit:'wand',windows:2,room:'bedroom',extras:['meter'],measured:true});
  assert.ok(shoppingPlan({...plan,extras:[]},[model]).cartHref);
  const {lines,cartHref}=shoppingPlan(plan,[model]);
  assert.equal(lines[0].destination,model.affiliateUrl);
  assert.equal(lines[1].destination,undefined);
  assert.equal(lines[1].extra.kind,'Separate device');
  assert.equal(cartHref,null);
  assert.equal(shoppingPlan({...plan,measured:false},[model]).lines.length,0);
});

test('A selected solar panel follows each curtain motor through partial prices and a complete store estimate',t=>{
  const previous=globalThis.document;
  globalThis.document=new EventTarget();
  t.after(()=>{publishOffers([]);if(previous)globalThis.document=previous;else delete globalThis.document;});
  const plan=readSetup({fit:'curtain',mode:'blinds',room:'bedroom',windows:2,measured:true,extras:['solar'],ceiling:200});
  const offers=['curtain','solar'].map((key,index)=>({...accessories[key],brand:'SwitchBot',store:'SwitchBot',
    currency:'USD',price:index===0?90:15,url:'https://merchant.example/'+key,observedAt:new Date().toISOString(),validUntil:new Date(Date.now()+60000).toISOString()}));
  publishOffers([offers[0]]);
  const partial=shoppingPlan(plan,[]);
  assert.deepEqual(partial.prices,[90,90,undefined,undefined]);
  assert.equal(checkBudget(partial.prices,plan.ceiling).status,'partial');
  assert.equal(partial.cartHref,null);
  publishOffers(offers);
  const complete=shoppingPlan(plan,[]);
  assert.deepEqual(complete.lines.map(line=>[line.key,line.optional,line.count]),[['curtain',false,2],['solar',true,2]]);
  assert.deepEqual(complete.prices,[90,90,15,15]);
  assert.equal(checkBudget(complete.prices,plan.ceiling).status,'over');
  assert.deepEqual(complete.lines.map(line=>line.destination),offers.map(o=>o.url));
  assert.equal(complete.cartHref,null);
});

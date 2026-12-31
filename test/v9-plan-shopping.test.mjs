import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {checkBudget, readSetup} from '../src/lib/setup-plan.ts';
import {savedPlans, storeRoom, restoreRoom, shoppingPlan} from '../src/lib/home-plans.ts';
import {publishOffers} from '../src/lib/local-offers.ts';
import {canTransferAmazonAsin,completeAmazonSelection} from '../src/lib/cart-store.js';

const bedroom=readSetup({room:'bedroom',fit:'wand',windows:2,control:'remote',system:'apple',measured:true,ceiling:200});
const catalog=['switchbot-blind-tilt','switchbot-hub-2'].map(slug=>{
  const source=readFileSync(new URL('../src/content/products/'+slug+'.yaml',import.meta.url),'utf8');
  return Object.fromEntries(['slug','asin','name','brand','model','affiliateUrl'].map(key=>[
    key,new RegExp('^'+key+': "?([^"\\r\\n]+)"?$','m').exec(source)[1]
  ]));
});

test('Complete transfers reject missing models, duplicate identities and changed quantities',()=>{
  const main={asin:'B0CH45HPZT',count:2};
  for(const missing of [null,{}, {asin:'unknown',count:1},{...main,count:1},
    ...[0,10,1.5,'2',undefined].map(count=>({asin:'B091FXQQMQ',count}))]){
    assert.equal(completeAmazonSelection([main,missing]),null);
    assert.equal(completeAmazonSelection([missing,main]),null);
  }
  assert.equal(completeAmazonSelection([]),null);
  assert.equal(canTransferAmazonAsin('B091FXQQMQ'),true);
  const cart=new URL(completeAmazonSelection([main,{asin:'B091FXQQMQ',count:9}]));
  assert.deepEqual(Object.fromEntries(cart.searchParams),{AssociateTag:'flowhomedev-20',
    'ASIN.1':main.asin,'Quantity.1':'2','ASIN.2':'B091FXQQMQ','Quantity.2':'9'});
});

test('A saved display plan cannot transfer only the optional plug when the primary listing is unavailable',()=>{
  const state=readSetup({mode:'voice',room:'living',system:'google',pick:'nest',extras:['plug']});
  const model=(slug,asin)=>({slug,asin,affiliateUrl:'https://www.amazon.com/dp/'+asin+'?tag=flowhomedev-20'});
  const plug=model('tp-link-kasa-smart-plug-mini','B091FXQQMQ');
  const display=model('google-nest-hub-2nd-gen','B012345678');
  const bad=[undefined,{...display,affiliateUrl:plug.affiliateUrl},model(display.slug,plug.asin)];
  for(const primary of bad){
    const result=shoppingPlan(state,[primary,plug].filter(Boolean));
    assert.equal(result.lines.length,2);
    assert.equal(result.lines[1].destination,plug.affiliateUrl);
    assert.equal(result.lines[1].optional,true);
    if(primary?.asin!==plug.asin)assert.equal(result.lines[0].destination,undefined);
    assert.equal(result.cartHref,null);
  }
  const valid=shoppingPlan(state,[display,plug]);
  const params=new URL(valid.cartHref).searchParams;
  assert.deepEqual([params.get('ASIN.1'),params.get('ASIN.2')],[display.asin,plug.asin]);
});

test('Two windows and one bridge reach a single tagged Amazon cart without exporting room data or guessing prices',()=>{
  const {lines,cartHref,prices}=shoppingPlan({...bedroom,affiliateUrl:'https://invalid.example/',price:1},catalog);
  assert.deepEqual(lines.map(x=>[x.model.slug,x.count,x.shop]),[['switchbot-blind-tilt',2,'Amazon'],['switchbot-hub-2',1,'Amazon']]);
  assert.deepEqual(prices,[undefined,undefined,undefined]);
  assert.equal(checkBudget(prices,bedroom.ceiling).status,'partial');
  const url=new URL(cartHref);
  assert.equal(url.origin,'https://www.amazon.com');
  assert.equal(url.pathname,'/gp/aws/cart/add.html');
  assert.deepEqual(Object.fromEntries(url.searchParams),{AssociateTag:'flowhomedev-20','ASIN.1':catalog[0].asin,'Quantity.1':'2','ASIN.2':catalog[1].asin,'Quantity.2':'1'});
  const owned=shoppingPlan({...bedroom,control:'owned'},catalog);
  assert.equal(owned.lines.length,1);
  assert.equal(new URL(owned.cartHref).searchParams.get('Quantity.1'),'2');
});

test('An unchecked fit or missing bridge offers no purchase. Incomplete selections never transfer as a whole',()=>{
  for(const invalid of [{measured:false},{control:'mini'},{control:'near'}]) {
    const result=shoppingPlan({...bedroom,...invalid},catalog);
    assert.equal(result.cartHref,null);
    assert.equal(result.lines.length,0);
  }
  const mixed=shoppingPlan({...bedroom,system:'any',control:'mini'},catalog);
  assert.equal(mixed.cartHref,null);
  assert.equal(mixed.lines[1].destination,undefined);
  assert.equal(new URL(mixed.lines[1].model.url).hostname,'us.switch-bot.com');
  for(const variant of [catalog.slice(0,1),[catalog[0],{...catalog[1],affiliateUrl:catalog[0].affiliateUrl}],[catalog[0],{...catalog[1],affiliateUrl:'https://invalid.example/'}]]){
    const result=shoppingPlan(bedroom,variant);
    assert.equal(result.cartHref,null);
    assert.equal(result.lines[1].destination,undefined);
  }
});

test('Current offers keep their own link, totals reflect quantities, expired or mismatched offers never claim a price',t=>{
  const previous=globalThis.document;
  globalThis.document=new EventTarget();
  t.after(()=>{publishOffers([]);if(previous)globalThis.document=previous;else delete globalThis.document;});
  const offers=catalog.map((model,i)=>({...model,currency:'USD',store:'SwitchBot',price:i===0?69.99:49,
    url:'https://merchant.example/'+i,observedAt:new Date().toISOString(),validUntil:new Date(Date.now()+60000).toISOString()}));
  publishOffers(offers);
  const live=shoppingPlan(bedroom,catalog);
  assert.equal(live.cartHref,null);
  assert.deepEqual(live.prices,[69.99,69.99,49]);
  assert.deepEqual(live.lines.map(row=>row.destination),offers.map(o=>o.url));
  publishOffers([offers[0],{...offers[1],model:'wrong model'}]);
  const mixed=shoppingPlan(bedroom,catalog);
  assert.equal(mixed.cartHref,null);
  assert.deepEqual(mixed.prices,[69.99,69.99,undefined]);
  assert.deepEqual(mixed.lines.map(row=>row.shop),['SwitchBot','Amazon']);
  for(const invalid of [{observedAt:undefined},{observedAt:new Date(Date.now()+30000).toISOString()},{price:-2},{price:NaN},{currency:'EUR'}]){
    publishOffers(offers.map(o=>({...o,...invalid})));
    assert.ok(shoppingPlan(bedroom,catalog).prices.every(price=>price===undefined));
  }
  publishOffers(offers.map(o=>({...o,validUntil:new Date(0).toISOString()})));
  const expired=shoppingPlan(bedroom,catalog);
  assert.deepEqual(expired.prices,[undefined,undefined,undefined]);
  assert.ok(expired.cartHref);
});

test('Undoing a removal keeps quantities and cannot overwrite a newer room in another tab',t=>{
  const db=new Map();
  const old=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:key=>db.get(key)??null,setItem:(key,value)=>db.set(key,value),removeItem:key=>db.delete(key),
  }});
  t.after(()=>{if(old)Object.defineProperty(globalThis,'localStorage',old);else delete globalThis.localStorage;});
  assert.ok(storeRoom('test',bedroom));
  assert.ok(storeRoom('test',bedroom,true));
  assert.deepEqual(savedPlans('test'),[]);
  assert.ok(restoreRoom('test',bedroom));
  assert.deepEqual(savedPlans('test'),[bedroom]);
  assert.ok(storeRoom('test',{...bedroom,windows:3}));
  assert.equal(restoreRoom('test',bedroom),false);
  assert.equal(storeRoom('test',bedroom,true),false);
  assert.equal(savedPlans('test')[0].windows,3);
});

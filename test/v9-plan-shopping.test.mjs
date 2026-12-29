import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {checkBudget, readSetup} from '../src/lib/setup-plan.ts';
import {savedPlans, storeRoom, restoreRoom, shoppingPlan} from '../src/lib/home-plans.ts';
import {publishOffers} from '../src/lib/local-offers.ts';

const bedroom=readSetup({room:'bedroom',fit:'wand',windows:2,control:'remote',system:'apple',measured:true,ceiling:200});
const catalog=['switchbot-blind-tilt','switchbot-hub-2'].map(slug=>{
  const source=readFileSync(new URL('../src/content/products/'+slug+'.yaml',import.meta.url),'utf8');
  return Object.fromEntries(['slug','asin','name','brand','model','affiliateUrl'].map(key=>[
    key,new RegExp('^'+key+': "?([^"\\r\\n]+)"?$','m').exec(source)[1]
  ]));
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
    url:'https://merchant.example/'+i,validUntil:new Date(Date.now()+60000).toISOString()}));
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

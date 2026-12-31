import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync,readdirSync } from 'node:fs';
import {parse} from 'yaml';
import {cameraFit} from '../src/lib/camera-intent.ts';
import {matchesCatalogQuery,recoveryQueries} from '../src/lib/catalog-filter.js';
import {cardComparisons} from '../src/lib/card-compare.ts';
import {makeShortlist,comparisonUrl,pickerScope,eligibleChoices,previousComparison,rememberTask,readTask} from '../src/lib/compare-scope.ts';

const dir=new URL('../src/content/products/',import.meta.url);
const products=readdirSync(dir).filter(file=>file.endsWith('.yaml')).map(file=>parse(readFileSync(new URL(file,dir),'utf8'))).filter(p=>p.catalogActive);
const models=cardComparisons(products);
const index=products.map(({name,slug,asin,brand,category,model,wifi},i)=>({name,slug,asin,brand,category,model,wifi,cameraFit:cameraFit(products[i])}));
const ids=new Set(index.map(p=>p.slug));
const peers=slug=>models.get(slug)?.choices.map(c=>c.slug)??[];
const find=(query,rows=index)=>rows.filter(p=>matchesCatalogQuery(p,query)).map(p=>p.slug).sort();
const arlo='arlo-essential-outdoor-camera', blink='blink-outdoor-4', tapo='tapo-c120-security-camera', eufy='eufy-security-indoor-cam-c120';

test('same C120, camera, doorbell and lamp meaning in the editorial index and DOM dataset',()=>{
  for(const [query,expected] of [
    ['Tapo C120 vs Eufy C120',[eufy,tapo]], ['C120 vs Tapo',[tapo]], ['C120 battery',[]], ['eufy C120 outside',[]],
    ['outdoor wifi camera',[arlo,blink,tapo]],['outdoor Wi-Fi camera',[arlo,blink,tapo]],['camera no Wi-Fi',[]],
    ['doorbell camera',find('video doorbell')],['doorbell with camera',find('video doorbell')],
    ['smart plug for a lamp',['tp-link-kasa-smart-plug-mini']],['smart plug for lamp',['tp-link-kasa-smart-plug-mini']],
    ['outdoor smart plug',[]],['battery operated camera',[arlo,blink]]
  ]){
    assert.deepEqual(find(query),expected,query);
    assert.deepEqual(find(query,products),expected,query);
    assert.deepEqual(find(query,index.map(p=>({...p,wifi:p.wifi?'true':undefined}))),expected,query);
  }
  assert.equal(find('doorbell camera').length,1);
  assert.ok(!recoveryQueries(index,'smart plug for lamp').includes('blinds'));
});

test('the card, header, shared picker and same-tab return enforce one result set',()=>{
  for(const [q,left,expected] of [['outdoor camera',tapo,[arlo,blink]], ['battery camera',arlo,[blink]],
    ['camera without subscription',blink,[tapo]], ['plug-in camera outside',tapo,[]]]){
    const match=find(q);
    const list=makeShortlist(match,peers,left,eufy);
    const url=new URL(comparisonUrl(list),'https://flowhome.dev');
    assert.equal(url.pathname,'/compare/');
    assert.equal(url.hash,'#picker-heading');
    assert.ok(!url.searchParams.has('q'));
    const allowed=pickerScope(url.searchParams,ids);
    assert.deepEqual(allowed,match);
    assert.deepEqual(eligibleChoices(models.get(left).choices,allowed).map(c=>c.slug).sort(),expected);
    assert.equal(list.first,left);
    assert.ok(expected.length ? expected.includes(list.second) : !list.second);
    url.searchParams.delete('matches');
    assert.deepEqual(pickerScope(url.searchParams,ids,list),match);
    url.searchParams.set('scope','all');
    assert.equal(pickerScope(url.searchParams,ids,list),null);
  }
  assert.equal(makeShortlist([],peers),undefined);
  assert.deepEqual(pickerScope(new URLSearchParams({first:tapo,matches:'fake'}),ids),[tapo]);
  assert.deepEqual(pickerScope(new URLSearchParams({first:tapo,matches:'bad.'+tapo+'.'+tapo}),ids),[tapo]);
});

test('last task is tab-scoped, allows only valid power choices, expires and clears',()=>{
  const store=new Map();
  const old=Object.getOwnPropertyDescriptor(globalThis,'sessionStorage');
  Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:{
    getItem:key=>store.get(key),setItem:(k,v)=>store.set(k,v),removeItem:key=>store.delete(key)
  }});
  try{
    rememberTask('porch','battery');
    assert.deepEqual(readTask(),{need:'porch',power:'battery'});
    assert.equal(readTask(Date.now()+3600001),undefined);
    rememberTask('floors','battery');
    assert.deepEqual(readTask(),{need:'floors',power:''});
    rememberTask();
    assert.equal(readTask(),undefined);
    store.set('flowhome:comparison:v1',JSON.stringify({time:Date.now(),diff:true,ids:['https://invalid.invalid/'],first:'https://invalid.invalid/'}));
    assert.equal(previousComparison(),undefined);
  }finally{
    if(old)Object.defineProperty(globalThis,'sessionStorage',old);else delete globalThis.sessionStorage;
  }
});

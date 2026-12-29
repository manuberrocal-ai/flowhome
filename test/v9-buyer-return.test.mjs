import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {partner,compareReturn,wandResult} from '../src/pages/product/_buying-path.ts';
import {comparisonConfigs} from '../src/lib/comparison-content.ts';

const root=new URL('../src/content/products/',import.meta.url);
const active=new Set(readdirSync(root).filter(name=>name.endsWith('.yaml') && /^catalogActive:\s+true$/m.test(readFileSync(new URL(name,root),'utf8'))).map(name=>name.slice(0,-5)));
const wand='switchbot-blind-tilt',hub='switchbot-hub-2';

test('the sizing aid matches the documented interval and isolated 12 mm option',()=>{
  const source=readFileSync(new URL(wand+'.yaml',root),'utf8');
  assert.match(source,/6\.2-10\.2 mm or 12 mm/);
  for(const value of ['6.2',' 7.2 ','10,2','12','12.000'])assert.equal(wandResult(value),'listed');
  for(const value of ['6.199','10.201','11','11.999','12.001','24'])assert.equal(wandResult(value),'unlisted');
  for(const value of ['0','8in','8e0','-8','8.0001'])assert.equal(wandResult(value),'invalid');
  assert.equal(wandResult(' '),'empty');
});

test('a single product never defaults to a random device from another category',()=>{
  assert.equal(partner(wand,active,comparisonConfigs),hub);
  assert.equal(partner('echo-dot-5th-gen',active,comparisonConfigs),'echo-show-8-3rd-gen');
  assert.equal(partner('tp-link-kasa-smart-dimmer-hs220',active,comparisonConfigs),'tp-link-kasa-smart-light-switch-hs200');
  assert.equal(partner('levoit-core-300s-air-purifier',active,comparisonConfigs),'');
  assert.equal(partner(wand,new Set([wand]),comparisonConfigs),'');
});

test('return from each product preserves both active selections, order and differences filter',()=>{
  assert.ok(active.size>=28);
  for(const first of active)for(const second of active){
    if(first===second)continue;
    for(const current of [first,second])for(const mode of ['all','diff']){
      const path=compareReturn('#pair='+[first,second,mode].join(','),current,active);
      assert.equal(path,'/compare/?first='+first+'&second='+second+'&show='+mode+'#picker-heading');
    }
  }
});

test('invalid, duplicate and unrelated comparison links do not override product actions',()=>{
  for(const hash of ['#pair='+wand+','+wand+',diff','#pair='+wand+',xxx,all','#pair='+wand+','+hub+',bad','#pair='+wand+','+hub+',diff,extra','#installation-checks']){
    assert.equal(compareReturn(hash,wand,active),null);
  }
  assert.equal(compareReturn('#pair='+wand+','+hub+',diff','echo-dot-5th-gen',active),null);
});

test('mobile offer return is opt-in after the first panel and yields to in-flow actions',()=>{
  const source=readFileSync(new URL('../src/pages/product/[slug].astro',import.meta.url),'utf8');
  assert.match(source,/pastHeader && !visibleActions.size/);
  assert.match(source,/\.v8-offer-jump\[data-ready\]/);
  assert.match(source,/observer.observe\(header\)/);
  assert.ok(source.includes('.v9-profile a[rel~=sponsored],.v9-profile [data-flow-cart-add],.sticky-cta,footer'));
});

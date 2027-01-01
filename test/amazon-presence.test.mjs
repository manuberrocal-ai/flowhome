import assert from 'node:assert/strict';
import {test} from 'node:test';
import {publicStore,keepFirstMatch,storeNote} from '../scripts/lib/amazon-presence.mjs';

const active='flowhomedev-20',old='flowhome-20';
const products=[
  {slug:'meross-smart-garage-door-opener',asin:'B000000001',catalogActive:true},
  {slug:'amazon-smart-thermostat',asin:'B000000002',catalogActive:true},
  {slug:'old-generation',asin:'B000000003',catalogActive:false}
];
const [meross,thermostat]=products;
const href=p=>'https://www.amazon.com/dp/'+p.asin+'?tag='+active;
const button=p=>'<a data-fh-amazon-cta data-cta-position="buy" data-product-slug="'+p.slug+'" data-asin="'+p.asin+
  '" href="'+href(p)+'" rel="nofollow sponsored noopener" referrerpolicy="strict-origin" target="_blank">Check price</a>';
const quiz=(rows=[meross,thermostat])=>'<script id="quiz-catalog" type="application/json">'+
  JSON.stringify(rows.map(p=>({...p,amazonUrl:href(p),affiliateUrl:href(p)})))+'</script>';
const paths=['/','/product/'+meross.slug+'/','/product/'+thermostat.slug+'/','/quiz/'];
const contents=[button(meross)+button(thermostat),button(meross),button(thermostat),quiz()];
const html=inner=>'<html><body>'+inner+'</body></html>';
const response=(body,options={})=>new Response(body,{headers:{'content-type':'text/html; charset=utf-8'},...options});
const run=(edit=(s)=>s,collection=products)=>publicStore(collection,async url=>{
  const i=paths.indexOf(new URL(url).pathname);
  return response(edit(html(contents[i]),i));
});

test('reader visits just four fixed first-party pages, with no script, redirect, retailer or cookie',async()=>{
  const requests=[];
  const result=await publicStore(products,async(url,opts)=>{
    requests.push({url,opts});
    const i=paths.indexOf(new URL(url).pathname);
    return response(html(contents[i])+(i===0?'<script type="module" src="/_astro/index.astro_1.N4_hT-1.js"></script>':''));
  });
  assert.equal(result.status,'current');
  assert.deepEqual(requests.map(r=>r.url),paths.map(p=>'https://flowhome.dev'+p));
  for(const {opts} of requests){
    assert.equal(opts.method,'GET');
    assert.equal(opts.redirect,'error');
    assert.equal(opts.credentials,'omit');
    assert.deepEqual(opts.headers,{accept:'text/html'});
    assert.ok(opts.signal instanceof AbortSignal);
  }
  assert.deepEqual(result.observations.map(r=>[r.buttons,r.models]),[[2,0],[1,0],[1,0],[0,2]]);
  assert.equal(result.expected,active);
  assert.doesNotMatch(JSON.stringify(result), /www\.amazon\.com/i);
});

test('observing the former ID or a mixed launch cannot certify the new one',async()=>{
  assert.equal((await run(h=>h.replaceAll(active,old))).status,'retired');
  assert.equal((await run((h,i)=>i===3?h.replaceAll(active,old):h)).status,'mixed');
  assert.equal((await run((h,i)=>i===3?h.replace(active,old):h)).status,'mixed');
  assert.equal((await run((h,i)=>i===0?h.replace(active,'different-20'):h)).status,'mismatch');
  assert.equal((await run((h,i)=>i===2?h.replace('?tag='+active,''):h)).status,'mismatch');
  assert.equal((await run((h,i)=>i===1?h.replace(active,active+'&tag='+active):h)).status,'mismatch');
});

test('the right account never masks the wrong ASIN, CTA attributes or a partial quiz',async()=>{
  for(const [index,alter] of [
    [1,()=>html(button(thermostat))],
    [2,h=>h.replace(thermostat.asin,meross.asin)],
    [0,h=>h.replace('nofollow sponsored','nofollow')],
    [0,h=>h.replace('https://www.amazon.com','https://example.org')],
    [3,()=>html(quiz([thermostat]))],
    [3,()=>html(quiz([thermostat,thermostat]))],
    [3,h=>h.replace(meross.asin,thermostat.asin)]
  ]){
    const report=await run((h,i)=>i===index?alter(h):h);
    assert.equal(report.status,'mismatch');
  }
  await assert.rejects(run(undefined,[]),/invalid_catalog/);
  await assert.rejects(run(undefined,[meross,meross]),/invalid_catalog/);
});

test('missing data, HTTP errors, truncation and non-HTML responses stay unverified',async()=>{
  for(const failure of [
    ()=>response(html('')),()=>response(html(button(meross)),{status:403}),
    ()=>response(html(button(meross)),{headers:{'content-type':'application/json'}}),
    ()=>response(html(button(meross)).slice(0,-2)),
    ()=>response(html(button(meross))+'<script type="module" src="/_astro/partial.js">'),
    ()=>response(html(button(meross)+' '.repeat(2_000_001))),
    ()=>{throw Error('private detail')}
  ]){
    const r=await publicStore(products,async url=>url.endsWith('.dev/')?failure():response(html(contents[paths.indexOf(new URL(url).pathname)])));
    assert.equal(r.status,'unverified');
    assert.equal(r.observations.filter(o=>o.status==='current').length,3);
    assert.ok(!JSON.stringify(r).includes('private detail'));
  }
  const missing=await run((h,i)=>i===3?html('no quiz'):h);
  assert.equal(missing.status,'unverified');
  assert.equal((await run((h,i)=>i===3?html(quiz()+quiz()):h)).status,'unverified');
});

test('preserve the first positive observation separately, never infer a sale or backdate a launch',async()=>{
  const report=await run();
  const first=keepFirstMatch(report,null);
  assert.equal(first.firstMatch,report.checkedAt);
  const previous=await run(h=>h.replaceAll(active,old));
  assert.equal(keepFirstMatch(previous,null).firstMatch,null);
  const rollback=keepFirstMatch(previous,first);
  assert.equal(rollback.firstMatch,first.checkedAt);
  assert.match(storeNote(rollback).join(' '),/Volvió a aparecer/);
  assert.equal(keepFirstMatch(previous,{...first,expected:old}).firstMatch,null);
  assert.equal(keepFirstMatch(previous,{...first,firstMatch:'2099-01-01T00:00:00.000Z'}).firstMatch,null);
  assert.equal(keepFirstMatch(previous,{...first,firstMatch:'unknown'}).firstMatch,null);
  assert.match(storeNote(first).join(' '),/no acreditan ventas/);
  assert.match(storeNote().join(' '),/incompleta/);
});

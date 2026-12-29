import test from 'node:test';
import assert from 'node:assert/strict';
import {checkSwitchBot} from '../scripts/lib/cj-windows.mjs';
import {commercialBoard} from '../scripts/lib/v8-commercial.mjs';
const now=new Date('2026-12-19T23:50:00Z');
const item=(n,change={})=>({id:'demo-'+n,advertiserId:'5661292',brand:'SwitchBot',isDeleted:false,
  targetCountry:'US',availability:'in stock',price:{amount:'39.99',currency:'USD'},lastUpdated:'2022-08-19T04:00:00Z',...change});
const page=(rows,total=rows.length)=>({status:'products',data:{shoppingProducts:{count:rows.length,totalCount:total,resultList:rows}}});
const fake=data=>n=>n?data:{status:'joined'};

test('Windows CJ check never treats stale stock as current and never emits product rows',async()=>{
  const rows=Array.from({length:21},(_,i)=>item(i));
  const r=await checkSwitchBot(fake(page(rows)),now);
  assert.equal(r.usdRecords,21);
  assert.equal(r.usRecords,21);
  assert.equal(r.latestUpdate,'2022-08-19T04:00:00.000Z');
  assert.equal(r.freshRecords,0);
  assert.equal(r.inStockFresh,0);
  assert.ok(!JSON.stringify(r).includes('demo-'));
  const board=commercialBoard({generatedAt:now.toISOString(),market:{rows:[]},summary:{},switchBotCJ:{status:'disabled'},cjAccount:r});
  assert.match(board,/Afiliación activa/);
  assert.match(board,/2022-08-19/);
  assert.match(board,/stock queda sin confirmar/);
});
test('An incomplete page, repeated identifiers or a mismatched currency cannot inflate counts',async()=>{
  for(const p of [page([item(1)],2),page([item(1),item(1)]),page([item(2,{price:{amount:90,currency:'EUR'}})]),page([item(1,{advertiserId:'other'})])]){
    const r=await checkSwitchBot(fake(p),now);
    assert.equal(r.feed,'incomplete');
    assert.equal(r.usdRecords,null);
  }
});
test('Account and feed permissions remain independent and failures do not leak details',async()=>{
  for(const status of ['credentials_required','unknown','not_confirmed']){
    const result=await checkSwitchBot(n=>{assert.equal(n,0);return {status};},now);
    assert.equal(result.status,status);
    assert.equal(result.usdRecords,null);
  }
  const denied=await checkSwitchBot(fake({status:'http_error',code:403}),now);
  assert.equal(denied.status,'joined');assert.equal(denied.feed,'http_403');
  const failed=await checkSwitchBot(()=>{throw Error('private-message');},now);
  assert.equal(failed.status,'unavailable');
  assert.doesNotMatch(JSON.stringify(failed),/private-message/);
});
test('The check counts all pages once and validates recent US stock, price and age',async()=>{
  const rows=Array.from({length:100},(_,i)=>item(i));
  const changed=[item(100,{lastUpdated:now.toISOString()}),item(101,{lastUpdated:now.toISOString(),availability:'out of stock'}),
    item(102,{lastUpdated:'2026-12-18T23:50:00Z'}),item(103,{lastUpdated:'2026-12-21T01:00:00Z'}),
    item(104,{lastUpdated:now.toISOString(),targetCountry:'CA'})];
  const calls=[];
  const r=await checkSwitchBot(n=>{calls.push(n);return n===0?{status:'joined'}:page(n===1?rows:changed,105);},now);
  assert.deepEqual(calls,[0,1,2]);
  assert.equal(r.feed,'complete');
  assert.ok('usRecords' in r);
  assert.equal(r.usRecords,104);assert.equal(r.usdRecords,105);
  assert.equal(r.freshRecords,2);assert.equal(r.inStockFresh,1);
});

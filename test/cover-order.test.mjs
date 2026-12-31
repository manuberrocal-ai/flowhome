import test from 'node:test';
import assert from 'node:assert/strict';
import { periodFor } from '../scripts/lib/income.mjs';
import { coverOrder } from '../scripts/lib/cover-order.mjs';
const now = new Date('2026-12-30T15:31:25.522Z');
const ids=['echo-dot-5th-gen','tapo-c120-security-camera','roborock-q5-plus'];
const fixture=()=>({
  asOf:now.toISOString(),period:periodFor(now),users:200,issues:[],clickDetail:true,
  publicStore:{status:'current'},amazonAt:now.toISOString(),googleAt:now.toISOString(),
  amazon:{hasDetail:true,shipped:8,netUSD:21},cj:{unassigned:0,firmUSD:0,pendingUSD:400},
  milestone:{amazon:'confirmed',cj:'pending'},netUSD:21,per100:10.5,
  products:ids.map((slug,i)=>({slug,network:'Amazon',orders:[1,4,3][i],clicks:[60,29,21][i],
   netUSD:[1,8,12][i],per100:[.5,4,6][i],priority:i?'priorizar':'validar con más ventas'}))
});
test('only the approved covers may move, by confirmed net earnings per 100, never gross offers',()=>{
 const x=fixture();
 x.trial=[{slug:ids[0],grossUSD:900}];
 assert.deepEqual(coverOrder(ids,x,now),{order:[ids[2],ids[1],ids[0]],reason:'qualified'});
 x.products[2].clicks=19;
 assert.deepEqual(coverOrder(ids,x,now).order,[ids[1],ids[0],ids[2]]);
});
test('no ranking on stale, unassigned, incomplete, mismatched or unqualified reports',()=>{
 for (const edit of [
  x=>x.issues.push('sin_amazon'),x=>x.period.amazonTag='flowhome-20',x=>x.amazon.hasDetail=false,
  x=>x.users=1,x=>x.cj.unassigned=1,x=>x.products[1].slug=null,x=>x.products[1].orders=8,
  x=>x.netUSD=100,x=>x.clickDetail=false,x=>x.products.push(x.products[0]),
  x=>x.publicStore.status='unknown',x=>x.amazonAt='2026-12-30T04:01:00Z',
  x=>x.products[1].per100=99,x=>x.asOf='2026-12-28T12:00:00Z',
  x=>x.period.amazonDayClosed=false,x=>x.products.forEach(r=>r.clicks=0)
 ]){
   const r=fixture();edit(r);assert.deepEqual(coverOrder(ids,r,now).order,ids,String(edit));
 }
 assert.deepEqual(coverOrder(ids,null,now).order,ids);
});

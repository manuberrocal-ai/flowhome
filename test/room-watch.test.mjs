import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { roomWatch } from '../scripts/lib/room-watch.mjs';

const date = d => new Date(Date.UTC(2026,11,d,13));
const at = d => date(d).toISOString();
const ref = (d,available,market='US') => ({price:39.95,market,available,observedAt:at(d),validUntil:at(d+1)});
const check = (d,references,previous,extra={},networkAt=at(d)) => roomWatch({
  now:date(d),networkAt,previous,
  rooms:[{name:'Bedroom',items:[{slug:'sample'}]}],
  catalogReview:[{slug:'sample',linkValid:true,references,...extra}],
});

test('room watch distinguishes stock from source loss, region and partial failures',()=>{
  const stocked=check(1,[ref(1,true),ref(1,false)]);
  assert.equal(stocked.watch.covered,1);
  assert.equal(stocked.watch.rows[0].room,'Bedroom');
  for(const refs of [[],[ref(1,true)],[ref(2,true,'AR')],[ref(3,true)],[{...ref(2,false),price:0}]]) {
    assert.equal(check(2,refs,stocked.history).watch.rows[0].reason,'lost');
  }
  assert.equal(check(2,[ref(2,false)],stocked.history,{failedSources:['second']}).watch.rows[0].reason,'lost');
  const out=check(2,[ref(2,false)],stocked.history);
  assert.equal(out.watch.rows[0].reason,'sold_out');
  assert.equal(check(3,[ref(3,true)],out.history).watch.rows[0].reason,'return');
  assert.equal(check(3,[ref(3,true)],out.history,{linkValid:false}).watch.rows[0].reason,'destination');
  assert.equal(check(3,[{...ref(3,true),change:'lower'}]).watch.rows[0].reason,'lower');
  assert.doesNotMatch(JSON.stringify(stocked),/39\.95/);
});

test('gaps count distinct observed days only, expiry and offline replay never manufacture observations',()=>{
  const first=check(1,[]);
  const retry=check(1,[],first.history);
  assert.deepEqual(first,retry);
  const offline=check(2,[],retry.history,{},at(1));
  assert.deepEqual(offline.history,first.history);
  const gap=check(4,[],offline.history);
  assert.equal(gap.watch.rows[0].gaps,2);
  assert.equal(gap.watch.rows[0].reason,'repeat_gap');
  assert.equal(check(5,[ref(5,false)],gap.history).history[0].gaps,0);
  assert.equal(roomWatch({rooms:[{name:'Entryway',items:[{slug:'absent'}]}],catalogReview:[],now:date(4)}).watch.rows[0].reason,'missing_card');
});

test('every interactive room maps three unique model cards to internal research paths',()=>{
  const rooms=JSON.parse(readFileSync('data/rooms.json','utf8'));
  const items=rooms.flatMap(room=>room.items);
  assert.equal(new Set(items.map(item=>item.slug)).size,9);
  for(const room of rooms) {
    assert.equal(room.items.length,3);
    for(const size of [640,1200]) assert.ok(readFileSync('public/images/editorial/'+room.id+'-'+size+'.webp').length>0);
    for(const item of room.items) {
      assert.ok(readFileSync('src/content/products/'+item.slug+'.yaml','utf8').includes('slug: '+item.slug));
      assert.match(item.guide,/^\/(product|compare|best)\/[a-z0-9-]+\/(#installation-checks)?$/);
      assert.ok([item.x,item.y,item.tx,item.ty].every(coord=>coord>=10&&coord<=90));
    }
  }
});

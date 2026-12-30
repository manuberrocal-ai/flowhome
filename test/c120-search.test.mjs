import test from 'node:test';
import assert from 'node:assert/strict';
import {c120Search} from '../src/lib/c120-search.ts';

test('the shared C120 name offers a choice without guessing the room or swapping brands',()=>{
  for (const q of ['C120', 'C-120', '  c 120 camera ', 'Tapo C120 vs. eufy Indoor Cam C120', 'compare eufy and Tapo C120']) {
    assert.deepEqual(c120Search(q),{view:'choose',tapo:true,eufy:true},q);
  }
  assert.deepEqual(c120Search('Eufy Security Indoor Cam C120'),{view:'inside',tapo:false,eufy:true});
  assert.deepEqual(c120Search('tp-link C120'),{view:'choose',tapo:true,eufy:false});
  assert.deepEqual(c120Search('C120 indoors'),{view:'inside',tapo:true,eufy:true});
});

test('a C120 outdoor match must be Tapo and a different brand is only an alternative',()=>{
  for(const q of ['Tapo C120 outdoor','C120 for the front porch', 'C120 outside?', 'C120 outdoor camera','C120 outdoors','C120 porch']){
    assert.deepEqual(c120Search(q),{view:'outside',tapo:true,eufy:false},q);
  }
  assert.deepEqual(c120Search('eufy C120 outside'),{view:'outside',tapo:false,eufy:false});
  for(const q of ['C120 battery', 'battery-powered C120 for porch', 'eufy C120 battery']){
    assert.deepEqual(c120Search(q),{view:'battery',tapo:false,eufy:false},q);
  }
});

test('other models and extra requirements keep regular catalog filtering',()=>{
  for(const q of ['C1200','C-120A','C12','C120 case','c120 5GHz','C120 vs C220','C120 no battery','C120 SD card','C120 solar','C120 HomeKit','C120 front','C120 512GB','C120 <script>', 'cameras','porch','C120 powered', 'link C120','blinds','']){
    assert.equal(c120Search(q),undefined,q);
  }
});

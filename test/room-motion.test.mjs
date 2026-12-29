import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { bindRoomChoice } from '../src/lib/room-motion.ts';

test('tap immediately after a swipe still selects once if Chrome skips or duplicates click', t => {
  const button = new EventTarget();
  const selections = [];
  let target = button;
  button.contains = element => element === button;
  const original = globalThis.document;
  t.after(() => {
    if (original === undefined) delete globalThis.document;
    else globalThis.document = original;
  });
  globalThis.document = { elementFromPoint: () => target };
  bindRoomChoice(button,keyboard => selections.push(keyboard));
  const send = (name,props={}) => button.dispatchEvent(Object.assign(new Event(name),{
    pointerType:'touch', isPrimary:true, pointerId:4, clientX:100, clientY:150, detail:1, ...props
  }));
  send('pointerdown'); send('pointerup');
  assert.deepEqual(selections,[false]);
  send('click');
  assert.deepEqual(selections,[false]);
  send('pointerdown'); send('pointerup'); send('click');
  send('click',{detail:0});
  assert.deepEqual(selections,[false,false,true]);
  send('pointerdown'); send('pointercancel'); send('pointerup');
  send('pointerdown'); send('pointerup',{clientX:142});
  send('pointerdown'); send('pointerup',{pointerId:7});
  target = null;
  send('pointerdown'); send('pointerup');
  assert.deepEqual(selections,[false,false,true]);
  send('pointerdown',{pointerType:'mouse'}); send('pointerup',{pointerType:'mouse'}); send('click');
  assert.deepEqual(selections,[false,false,true,false]);
});

test('all nine room devices have one explanatory drawing and a native lighting control', () => {
  const rooms=JSON.parse(readFileSync('data/rooms.json','utf8'));
  const svg=readFileSync('src/components/RoomEffects.astro','utf8');
  const controls=readFileSync('src/components/RoomControls.astro','utf8');
  const tasks=rooms.flatMap(room => room.items.map(item=>item.key)).sort();
  assert.deepEqual([...svg.matchAll(/data-demo="([^"]+)"/g)].map(m=>m[1]).sort(),tasks);
  assert.match(controls,/<input type="range" aria-label="[^"]+" min="0" max="100"/);
  assert.match(controls,/touch-action:pan-y pinch-zoom/);
});

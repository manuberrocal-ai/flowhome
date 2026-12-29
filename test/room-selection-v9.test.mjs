import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { photoTargets, roomAction, setupRoomMotion } from '../src/lib/room-motion.ts';

const read = name => readFileSync(new URL('../'+name, import.meta.url), 'utf8');
const rooms = JSON.parse(read('data/rooms.json'));

test('each room hands off the correct model and room, or a useful local destination', () => {
  const plans = {
    cleaning:['cleaning','living'], lighting:['lighting','living'],
    blinds:['blinds','bedroom'], camera:['camera','entry'],voice:['voice','living'],
    bedside:['bedside','bedroom'],air:['air','bedroom'],lock:['lock','entry'],doorbell:['doorbell','entry'],
  };
  const items = rooms.flatMap(room => room.items);
  assert.equal(items.length,9);
  for (const item of items) {
    const next = roomAction(item);
    assert.ok(next.label.length>0);
    assert.ok(item.key in plans);
    assert.deepEqual([next.mode,next.room],plans[item.key]);
    assert.equal(next.href,undefined);
  }
  const home = read('src/pages/index.astro');
  assert.match(home,/data-open-studio=\{next.mode\} data-studio-room=\{next.room\}/);
  assert.match(home,/el.hidden = el.dataset.roomNext !== key/);
  assert.match(home,/class="room-guide-launch" href=\{next.href\}/);
});

test('the physical point for each item lies within its visible 3:2 photo hit area', () => {
  for (const item of rooms.flatMap(room => room.items)) {
    const [x,y,w,h] = photoTargets[item.key];
    assert.ok(x-w/2>=0 && x+w/2<=100 && y-h/2>=0 && y+h/2<=100, item.key);
    assert.ok(Math.abs(item.tx-x)<=w/2 && Math.abs(item.ty-y)<=h/2, item.key);
  }
  const css = read('src/styles/v9-home.css');
  assert.match(css,/\[data-room-object\]\s*\{[^}]*min-width:44px;[^}]*min-height:44px/);
  assert.doesNotMatch(css,/\.v4-hotspot[^{]*\{[^}]*(?:transform:|animation:)/);
});

test('tapping an object selects once, interrupted drags and lighting controls never select', t => {
  const original = globalThis.document;
  t.after(()=>{
    if(original===undefined) delete globalThis.document;
    else globalThis.document=original;
  });
  const target = new EventTarget();
  const bar = new EventTarget();
  const play = new EventTarget();
  const range = new EventTarget();
  const night = new EventTarget();
  const preference = new EventTarget();
  const label = {};
  const dusk = {style:{},animate(){}};
  const backdrop = {style:{}};
  const selected = [];
  let held = false;
  let eased = false;
  target.clientWidth=400;
  target.dataset={roomObject:'lighting'};
  target.querySelector=selector=>selector==='.room-dusk'?dusk:null;
  target.querySelectorAll=()=>[];
  target.closest=selector=>selector==='[data-room-object]' ? target : null;
  target.contains=el=>el===target;
  target.hasPointerCapture=()=>held;
  target.setPointerCapture=()=>{held=true;};
  target.releasePointerCapture=()=>{held=false;};
  Object.defineProperty(range,'valueAsNumber',{get:()=>Number(range.value)});
  range.setAttribute=(_,value)=>{ range.description=value; };
  night.dataset={lightLevel:'100'};
  bar.style={};
  bar.querySelector=selector=>selector==='input'?range:play;
  bar.querySelectorAll=()=>[night];
  play.querySelector=()=>label;
  play.toggleAttribute=()=>{};
  const parts={'.v4-scene':target,'.scene-controls':bar,'.room-dusk':dusk,'.room-night':backdrop};
  const explorer={
    querySelector:selector=>parts[selector], querySelectorAll:()=>[],
    toggleAttribute:(_,value)=>{eased=value;},
  };
  globalThis.document=Object.assign(new EventTarget(),{elementFromPoint:()=>target});
  const motion=setupRoomMotion(explorer,preference,key=>selected.push(key));
  const send=(type,x=100,y=90,id=1)=>target.dispatchEvent(Object.assign(new Event(type),{
    button:0,pointerId:id,clientX:x,clientY:y,isPrimary:true,
  }));
  send('pointerdown'); send('pointerup');
  assert.deepEqual(selected,[],'ignore unloaded photos');
  motion.photoLoaded(true);
  send('pointerdown'); send('pointerup'); send('click');
  assert.deepEqual(selected,['lighting']);
  send('pointerdown'); send('pointermove',224); send('pointerup',224);
  assert.equal(held,false);
  assert.equal(range.value,'50');
  assert.equal(dusk.style.opacity,'0.5');
  send('pointerdown'); send('pointermove',100,122); send('pointerup');
  send('pointerdown'); send('pointercancel'); send('pointerup');
  send('pointerdown'); send('pointerup',100,90,2); send('pointercancel');
  assert.deepEqual(selected,['lighting']);
  send('pointerdown'); send('pointerup');
  assert.deepEqual(selected,['lighting','lighting']);
  const pressNight=detail=>night.dispatchEvent(Object.assign(new Event('click'),{detail}));
  pressNight(1);
  assert.equal(eased,true);
  assert.equal(range.description,'Night');
  assert.equal(backdrop.style.opacity,'1');
  pressNight(0);
  assert.equal(eased,false,'keyboard changes should be instant');
  preference.matches=true;
  pressNight(1);
  assert.equal(eased,false,'respect reduced motion');
});

test('products and guides expose the blinds routes in shared navigation',()=>{
  const header=read('src/components/Header.astro');
  assert.match(header,/label: 'Smart blinds', href: '\/category\/smart-blinds\/'/);
  assert.match(header,/label: 'Blind motor fit guide', href: '\/plans\/automate-blinds\/'/);
});

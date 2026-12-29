import {test} from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {readSetup} from '../src/lib/setup-plan.ts';

// Resolve the same extensionless local imports as the Astro client bundle.
const hooks=registerHooks({resolve(spec,ctx,next){
  return next(['./scene-gestures','./room-motion','./setup-plan'].includes(spec)?spec+'.ts':spec,ctx);
}});
const {initScene}=await import('../src/lib/studio-scene.ts');
const {initViewer,previewModel}=await import('../src/lib/scene-gestures.ts');
hooks.deregister();

class Control extends EventTarget {
  dataset={};
  style={};
  attrs={};
  children=new Map();
  cues=[];
  clientWidth=500;
  querySelector(key){
    if(key===':focus-visible') return null;
    if(!this.children.has(key)) this.children.set(key,new Control());
    return this.children.get(key);
  }
  querySelectorAll(key){return this.children.get(key)||[];}
  setAttribute(k,v){this.attrs[k]=v;}
  removeAttribute(k){delete this.attrs[k];}
  toggleAttribute(k,v){this.attrs[k]=v;}
  closest(){return null;}
  setPointerCapture(id){this.capture=id;}
  hasPointerCapture(id){return this.capture===id;}
  releasePointerCapture(){this.capture=undefined;}
  getTotalLength(){return 120;}
  getPointAtLength(v){return {x:v,y:0};}
  animate(){
    const cue={cancel(){this.cancelled=true;}};
    this.cues.push(cue);
    return cue;
  }
  send(name,init={}){this.dispatchEvent(Object.assign(new Event(name),init));}
  append(){}
}
test('only exact 3D links open a preview without a model selection',()=>{
  assert.equal(previewModel('#studio-hub'),'hub');
  assert.equal(previewModel('#studio-motor'),'blinds');
  for(const hash of ['#studio','#studio-blinds','#studio-model-outdoor','#studio-hub-extra','#studio-motor/',''])
    assert.equal(previewModel(hash),null);
});

test('3D view keeps store and installation on the same device across openings',t=>{
  const prev={document:globalThis.document,window:globalThis.window};
  t.after(()=>{for(const [k,v] of Object.entries(prev))if(v===undefined)delete globalThis[k];else globalThis[k]=v;});
  globalThis.document={createElement:()=>new Control()};
  globalThis.window=new EventTarget();
  const root=new Control(),dialog=root.querySelector('.studio-viewer');
  dialog.showModal=()=>{dialog.open=true;};
  const selectors=['hub','blinds','unknown'].map(inspect=>Object.assign(new Control(),{dataset:{inspect}}));
  const panels=['switchbot-blind-tilt','switchbot-hub-2'].map(productCardSlug=>({dataset:{productCardSlug}}));
  root.children.set('[data-inspect]',selectors);
  dialog.children.set('[data-viewer-store]',panels);
  const inspect=initViewer(root);
  let clicks=0;
  for(const b of selectors)b.addEventListener('click',()=>{clicks++;});
  for(const [hash,slug] of [['#studio-hub','switchbot-hub-2'],['#studio-motor','switchbot-blind-tilt']]){
    inspect(previewModel(hash));
    assert.equal(dialog.open,true);
    assert.equal(clicks,0);
    assert.equal(dialog.querySelector('.studio-review').href,'/product/'+slug+'/#installation-checks');
    assert.deepEqual(panels.filter(p=>!p.hidden).map(p=>p.dataset.productCardSlug),[slug]);
    dialog.open=false;
  }
  for(const [index,slug] of [[0,'switchbot-hub-2'],[1,'switchbot-blind-tilt'],[0,'switchbot-hub-2']]){
    dialog.scrollTop=310;
    selectors[index].send('click',{detail:0});
    assert.equal(dialog.open,true);
    assert.equal(dialog.scrollTop,0);
    assert.equal(dialog.querySelector('.studio-review').href,'/product/'+slug+'/#installation-checks');
    assert.deepEqual(panels.filter(p=>!p.hidden).map(p=>p.dataset.productCardSlug),[slug]);
    dialog.open=false;
  }
  selectors[2].send('click',{detail:0});
  assert.equal(dialog.open,false);
});
function fixture(t){
  const prior={document:globalThis.document,matchMedia:globalThis.matchMedia};
  const pref=new Control();
  globalThis.document=new EventTarget();
  globalThis.matchMedia=()=>pref;
  t.after(()=>{for(const [k,v] of Object.entries(prior))if(v===undefined)delete globalThis[k];else globalThis[k]=v;});
  const root=new Control(),state=readSetup({room:'office',lamp:'switch',tone:'rose'});
  const photo=root.querySelector('.studio-photo');
  const images=['bedroom','entryway','living-room'].map(studioPhoto=>({ ...new Control(),dataset:{studioPhoto},addEventListener(){} }));
  photo.children.set('img',images);
  const dial=root.querySelector('#scene-value'), action=root.querySelector('.preview-switch');
  const writes=[];
  const scene=initScene(root,state,()=>writes.push({...state}));
  const enter=mode=>{state.mode=mode;scene.refresh();};
  return {root,state,photo,images,action,dial,pref,enter,writes,output:root.querySelector('output')};
}

test('Voice preview distinguishes a sample speaker from the chosen display across system changes',t=>{
  const {root,state,enter}=fixture(t);
  const hint=()=>root.querySelector('[data-scene-hint]').textContent;
  state.system='google';
  state.pick='nest';
  enter('voice');
  assert.equal(root.querySelector('.studio-stamp span').textContent,'Speaker example');
  assert.match(hint(),/Nest Hub display/);
  state.system='alexa';
  enter('voice');
  assert.doesNotMatch(hint(),/Nest Hub/);
  state.pick='display';
  enter('voice');
  assert.match(hint(),/Echo Show display/);
  enter('cleaning');
  assert.doesNotMatch(hint(),/Echo Show|Nest Hub/);
  assert.equal(root.querySelector('.studio-stamp span').textContent,'Example room');
});

test('changing the plan destination never moves a preview onto the wrong photograph',t=>{
  const {root,images,action,enter,state}=fixture(t);
  for(const room of ['office','entry','bedroom','living']){
    state.room=room;
    for(const [photo,modes] of Object.entries({'living-room':['voice','cleaning','lighting'],bedroom:['air','bedside','blinds','movie'],entryway:['camera','lock','doorbell']})){
      for(const mode of modes){
        enter(mode);
        assert.deepEqual(images.filter(i=>!i.hidden).map(i=>i.dataset.studioPhoto),[photo],mode);
        assert.equal(action.hidden,!['air','voice','bedside','doorbell','lock'].includes(mode));
        assert.equal(root.querySelector('.studio-slider').hidden,['lighting','lock','doorbell','movie'].includes(mode));
        if(mode==='bedside')assert.equal(root.dataset.tone,'rose');
      }
    }
  }
});

test('the entryway target follows the slider and a rightward drag, even after an interrupted swipe',t=>{
  const {state,photo,dial,enter,output}=fixture(t);
  enter('camera');
  const target=photo.querySelector('[data-layer=view]');
  // The center of the reticle is (486.5,410) relative to the lens at (787,87).
  function targetX(){
    const radians=Number(target.style.transform.slice(7,-4))*Math.PI/180;
    return 787-300.5*Math.cos(radians)-323*Math.sin(radians);
  }
  let previous=-Infinity;
  for(let n=0;n<=100;n++){
    dial.valueAsNumber=n;
    dial.send('input');
    const x=targetX();
    assert.ok(x>previous,'reticle must move right at '+n);
    assert.equal(output.textContent,n<34?'Left':n>66?'Right':'Center');
    previous=x;
  }
  dial.valueAsNumber=50;
  dial.send('input');
  const center=targetX();
  const pointer={pointerId:3,isPrimary:true,button:0,clientX:80,clientY:50};
  photo.send('pointerdown',pointer);
  photo.send('pointermove',{...pointer,clientX:150});
  photo.send('pointercancel',pointer);
  const after=targetX();
  photo.send('pointermove',{...pointer,clientX:10});
  assert.equal(targetX(),after);
  assert.ok(after>center && state.angle>50);
  dial.valueAsNumber=0;
  dial.send('input');
  assert.ok(targetX()<center);
});

test('horizontal swipes and keyboard edits agree, vertical scrolling and interrupted touches keep the level',t=>{
  const {state,photo,dial,action,enter,output}=fixture(t);
  const pointer={pointerId:2,isPrimary:true,button:0,clientX:20,clientY:50};
  for(const mode of ['bedside','voice','air']){
    enter(mode);
    const key=mode==='bedside'?'brightness':'level';
    dial.valueAsNumber=40;
    dial.send('input');
    photo.send('pointerdown',pointer);
    photo.send('pointermove',{...pointer,clientY:90});
    photo.send('pointermove',{...pointer,clientX:100});
    assert.equal(state[key],40);
    photo.send('pointerdown',pointer);
    photo.send('pointermove',{...pointer,clientX:90});
    photo.send('pointercancel',pointer);
    photo.send('pointermove',{...pointer,clientX:120});
    assert.equal(state[key],60);
    assert.equal(output.textContent,'60%');
    action.send('click',{detail:0});
    assert.equal(state[key],0);
    action.send('click',{detail:0});
    assert.equal(state[key],60);
    assert.equal(dial.attrs['aria-valuetext'],'60%');
  }
});

test('entry actions give feedback without persistence, and reduced motion interrupts an active alert',t=>{
  const {photo,action,pref,enter,writes,output}=fixture(t);
  enter('lock');
  action.send('click',{detail:0});
  assert.equal(output.textContent,'Locked');
  action.send('click',{detail:1});
  assert.equal(output.textContent,'Unlocked');
  enter('doorbell');
  const chime=photo.querySelector('[data-chime]');
  action.send('click',{detail:0});
  assert.equal(output.textContent,'1 ring');
  assert.equal(chime.cues.length,0);
  action.send('click',{detail:1});
  assert.equal(chime.cues.length,1);
  pref.matches=true;
  pref.send('change');
  assert.ok(chime.cues[0].cancelled);
  action.send('click',{detail:1});
  assert.equal(chime.cues.length,1);
  assert.equal(output.textContent,'3 rings');
  assert.deepEqual(writes,[]);
  enter('air');
  assert.equal(photo.querySelector('[data-breeze]').cues.length,0);
  enter('doorbell');
  assert.equal(output.textContent,'Ready');
});

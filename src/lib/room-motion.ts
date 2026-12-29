// A desk lamp, purifier or lock can be tapped directly as well as by its pin.
// The photo stays in the same 3:2 coordinate space at every viewport size.
// Centres and extents below are percentages of the original artwork.
export const photoTargets: Record<string, readonly [number,number,number,number]> = {
  cleaning:[79,83,21,15], voice:[61,44,10,15], lighting:[50,26,21,42],
  blinds:[82,23,34,46], bedside:[49,38,17,36], air:[76,75,14,35],
  lock:[32,51,12,27], doorbell:[63,56,9,27], camera:[84,14,17,18],
};

// Keep the current device. A comparison or setup guide is more useful than
// a simulator for a different model, even if it belongs to the same category.
type RoomAction = { label: string } & (
  { mode:import('./setup-plan').Mode; room:'living'|'bedroom'|'entry' } |
  { href:string }
);
export function roomAction(item:{ key:string; slug:string; guide:string; action:string }):RoomAction {
  switch(item.key) {
    case 'cleaning': return {mode:'cleaning',room:'living',label:'Preview cleaning route'};
    case 'lighting': return {mode:'lighting',room:'living',label:'Try a bulb or plug'};
    case 'blinds': return {mode:'blinds',room:'bedroom',label:'Find a motor that fits'};
    case 'camera': return {mode:'camera',room:'entry',label:'Preview camera coverage'};
    case 'voice': return {mode:'voice',room:'living',label:'Choose a speaker or display'};
    case 'bedside': return {mode:'bedside',room:'bedroom',label:'Try a bedside light'};
    case 'air': return {mode:'air',room:'bedroom',label:'Plan air care'};
    case 'lock': return {mode:'lock',room:'entry',label:'Check my door fit'};
    case 'doorbell': return {mode:'doorbell',room:'entry',label:'Plan my doorbell'};
    default: return {href:item.guide,label:item.action};
  }
}

// Chrome can omit the synthetic click immediately after a swipe. Accept an
// actual finger tap once, keeping native click for mouse, keyboard and AT.
export function bindRoomChoice(button:HTMLElement, choose:(keyboard:boolean)=>void) {
  let finger: {id:number; x:number; y:number} | undefined;
  let lastTap = -Infinity;
  button.addEventListener('pointerdown', event => {
    finger = event.pointerType==='touch' && event.isPrimary
      ? {id:event.pointerId,x:event.clientX,y:event.clientY} : undefined;
    lastTap = -Infinity;
  });
  button.addEventListener('pointercancel', () => { finger = undefined; });
  button.addEventListener('pointerup', event => {
    const start = finger;
    finger = undefined;
    if (start?.id !== event.pointerId || Math.hypot(event.clientX-start.x,event.clientY-start.y)>10) return;
    if (!button.contains(document.elementFromPoint(event.clientX,event.clientY))) return;
    lastTap = event.timeStamp;
    choose(false);
  });
  button.addEventListener('click', event => {
    if (event.detail && event.timeStamp-lastTap<750) return;
    choose(event.detail===0);
  });
}

// Only the lighting layers and the device diagrams move. The photo is the
// coordinate system for the nine pins, including during a drag or a resize.
export function setupRoomMotion(explorer: HTMLElement, preference: MediaQueryList, chooseObject:(key:string)=>void) {
  const scene = explorer.querySelector<HTMLElement>('.v4-scene')!;
  const bar = explorer.querySelector<HTMLElement>('.scene-controls')!;
  const range = bar.querySelector<HTMLInputElement>('input')!;
  const dusk = scene.querySelector<HTMLElement>('.room-dusk')!;
  const backdrop = explorer.querySelector<HTMLElement>('.room-night')!;
  const play = bar.querySelector<HTMLButtonElement>('.demo-toggle')!;
  const label = play.querySelector('span')!;
  const groups = Array.from(scene.querySelectorAll<SVGGElement>('[data-demo]'));
  const active: Animation[] = [];
  let group: SVGGElement | undefined;
  let pending = false;
  let ready = false;
  let drag: {id:number; x:number; y:number; value:number; span:number; engaged:boolean; target?:HTMLElement} | null = null;
  const still = () => preference.matches || typeof dusk.animate !== 'function';
  const updateButton = () => {
    play.toggleAttribute('data-showing', !!group);
    label.textContent = still() ? group ? 'Hide effect' : 'Show effect' : group ? 'Stop demo' : 'Play demo';
  };
  function stop() {
    for (const animation of active) {
      animation.onfinish = null;
      animation.cancel();
    }
    active.length = 0;
    group?.removeAttribute('data-active');
    group = undefined;
    pending = false;
    updateButton();
  }
  function start(staticView = false) {
    stop();
    if (!ready) return;
    group = groups.find(g => g.dataset.demo === explorer.dataset.task);
    if (!group) return;
    group.setAttribute('data-active','');
    updateButton();
    if (staticView || still()) return;
    const run = (element:Element, frames:Keyframe[], duration:number, delay=0, iterations=1) => {
      const animation = element.animate(frames, {
        duration, delay, iterations, fill:'both', easing:'cubic-bezier(.25,.58,.42,1)',
      });
      active.push(animation);
      return animation;
    };
    // Finite explanatory sequence. Its last frame clears the diagram even if
    // the tab was backgrounded. Re-selecting any pin cancels every layer.
    run(group,[{opacity:0},{opacity:1,offset:.08},{opacity:1,offset:.84},{opacity:0}],2450).onfinish = stop;
    group.querySelectorAll<SVGPathElement>('[data-trace]').forEach(path => {
      const distance = path.getTotalLength();
      path.style.strokeDasharray = String(distance);
      run(path,[{strokeDashoffset:String(distance)},{strokeDashoffset:'0'}],1350);
    });
    group.querySelectorAll('[data-wave]').forEach((wave,i) => run(wave,[
      {transform:'scale(.72)',opacity:0},{opacity:1,offset:.3},{transform:'scale(1.35)',opacity:0},
    ],760,i*125,2));
    group.querySelectorAll('[data-beat]').forEach((bar,i) => run(bar,[
      {transform:'scaleY(.4)'},{transform:'scaleY(1.2)'},{transform:'scaleY(.4)'},
    ],450,i*55,4));
    group.querySelectorAll('[data-ping]').forEach(point => run(point,[
      {opacity:0,transform:'scale(.9)'},{opacity:1,transform:'scale(1)'},{opacity:.5,transform:'scale(.93)'},
    ],680,group?.dataset.demo==='cleaning'?1040:180,2));
    group.querySelectorAll('[data-glow]').forEach(light => run(light,[
      {opacity:0,transform:'scale(.65)'},{opacity:1,transform:'scale(1.14)'},{opacity:.9,transform:'scale(1)'},
    ],1400));
    group.querySelectorAll('[data-slat]').forEach(slat => run(slat,[
      {transform:'scaleY(.16)'},{transform:'scaleY(1)',offset:.44},{transform:'scaleY(1)',offset:.64},{transform:'scaleY(.16)'},
    ],1920));
    group.querySelectorAll('[data-flow]').forEach((line,i) => run(line,[
      {opacity:0,transform:'translateY(16px)'},{opacity:1,offset:.32},{opacity:0,transform:'translateY(-36px)'},
    ],840,i*110,2));
    group.querySelectorAll('[data-bolt]').forEach(bolt => run(bolt,[
      {transform:'translateY(-11px)'},{transform:'translateY(0)'},
    ],460,160));
    group.querySelectorAll('[data-scan]').forEach(line => run(line,[
      {transform:'translateY(-83px)'},{transform:'translateY(80px)'},{transform:'translateY(-83px)'},
    ],1850));
  }
  function level(value:number, ease=false) {
    range.value = String(Math.round(value));
    const percent = range.valueAsNumber;
    range.setAttribute('aria-valuetext', percent===0 ? 'Daylight' : percent===100 ? 'Night' : percent+'% toward night');
    // Only discrete pointer actions ease. Dragging and keyboard changes
    // always follow the input directly, even midway through a transition.
    explorer.toggleAttribute('data-light-transition',ease && !still());
    dusk.style.opacity = String(percent/100);
    backdrop.style.opacity = dusk.style.opacity;
  }
  function release() {
    const pointer = drag?.id;
    drag = null;
    if (pointer!==undefined && scene.hasPointerCapture(pointer)) scene.releasePointerCapture(pointer);
  }
  scene.addEventListener('pointerdown',event => {
    if (!event.isPrimary) { release(); return; }
    if (!ready || event.button!==0 || (event.target as Element).closest('button')) return;
    const target=(event.target as Element).closest<HTMLElement>('[data-room-object]') ?? undefined;
    drag = {id:event.pointerId, x:event.clientX, y:event.clientY, value:range.valueAsNumber, span:scene.clientWidth*.62, engaged:false, target};
  });
  scene.addEventListener('pointermove',event => {
    if (event.pointerId!==drag?.id || !drag) return;
    const dx = event.clientX-drag.x;
    if (!drag.engaged) {
      if (Math.abs(dx)<7 && Math.abs(event.clientY-drag.y)<7) return;
      if (Math.abs(dx)<=Math.abs(event.clientY-drag.y)) { release(); return; }
      scene.setPointerCapture(event.pointerId);
      drag.engaged = true;
      stop();
    }
    level(drag.value + 100*dx/drag.span);
  });
  for (const name of ['pointerup','pointercancel','lostpointercapture','pointerleave'] as const) {
    scene.addEventListener(name,event => {
      if (drag?.id!==event.pointerId) return;
      if (name==='pointerleave' && scene.hasPointerCapture(event.pointerId)) return;
      const {target,engaged,x,y}=drag;
      release();
      if (name==='pointerup' && !engaged && target?.dataset.roomObject &&
          Math.hypot(event.clientX-x,event.clientY-y)<7 &&
          target.contains(document.elementFromPoint(event.clientX,event.clientY))) {
        chooseObject(target.dataset.roomObject);
      }
    });
  }
  range.addEventListener('input',()=>{ stop(); level(range.valueAsNumber); });
  bar.querySelectorAll<HTMLButtonElement>('[data-light-level]').forEach(button => {
    button.addEventListener('click',event => { stop(); level(Number(button.dataset.lightLevel),event.detail>0); });
  });
  play.addEventListener('click',event => {
    if (group) stop();
    else start(event.detail===0);
    if (event.detail===0 && group) label.textContent = 'Hide effect';
  });
  preference.addEventListener('change',stop);
  document.addEventListener('visibilitychange',()=>{ if (document.hidden) { release(); stop(); } });
  level(0);
  updateButton();
  return {
    select(autoPlay:boolean) {
      release();
      stop();
      pending = autoPlay && !still();
    },
    photoLoaded(loaded:boolean) {
      ready = loaded;
      bar.hidden = false;
      bar.inert = !loaded;
      bar.style.visibility = loaded ? '' : 'hidden';
      if (loaded && pending) start();
    },
  };
}

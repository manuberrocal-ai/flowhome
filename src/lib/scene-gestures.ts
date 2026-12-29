import { devices } from './setup-plan';
import { bindRoomChoice } from './room-motion';

// Retain native vertical scrolling, pinch zoom and the next tap after an interrupted drag.
export function horizontalDrag(surface:HTMLElement, read:()=>number, span:number, apply:(v:number)=>void) {
  let drag:{id:number;x:number;y:number;value:number;scale:number;active:boolean}|undefined;
  function release() {
    const id=drag?.id;
    drag=undefined;
    if (id!==undefined && surface.hasPointerCapture(id)) surface.releasePointerCapture(id);
  }
  surface.addEventListener('pointerdown',e=>{
    if (!e.isPrimary) return release();
    if (e.button!==0 || (e.target as Element).closest('button')) return;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,value:read(),scale:span/(surface.clientWidth*.7),active:false};
  });
  surface.addEventListener('pointermove',e=>{
    if (!drag || e.pointerId!==drag.id) return;
    const dx=e.clientX-drag.x;
    if (!drag.active) {
      const dy=e.clientY-drag.y;
      if (Math.max(Math.abs(dx),Math.abs(dy))<6) return;
      if (Math.abs(dx)<=Math.abs(dy)) return release();
      surface.setPointerCapture(drag.id);
      drag.active=true;
    }
    apply(Math.round(drag.value+dx*drag.scale));
  });
  for(const name of ['pointerup','pointercancel','lostpointercapture','pointerleave'] as const)
    surface.addEventListener(name,e=>{
      if (e.pointerId===drag?.id && !(name==='pointerleave' && surface.hasPointerCapture(e.pointerId))) release();
    });
  return release;
}

export function previewModel(hash:string) {
  if(hash==='#studio-hub')return 'hub';
  if(hash==='#studio-motor')return 'blinds';
  return null;
}

export function initViewer(root:HTMLElement) {
  const dialog=root.querySelector<HTMLDialogElement>('.studio-viewer')!;
  const stage=dialog.querySelector<HTMLElement>('.viewer-scene')!;
  const rig=dialog.querySelector<HTMLElement>('.viewer-rig')!;
  const range=dialog.querySelector<HTMLInputElement>('input')!;
  const button=dialog.querySelector<HTMLButtonElement>('[data-explode]')!;
  function rotate(value:number) {
    range.value=String(value);
    dialog.querySelector('output')!.textContent=range.value+'°';
    const scale=Math.min(1,stage.clientHeight/365,stage.clientWidth/325);
    rig.style.transform='scale3d('+scale+','+scale+','+scale+') rotateX(-14deg) rotateY('+range.value+'deg)';
  }
  // Build the illustration only on first inspection. All faces are local geometry.
  function geometry() {
    const piece=(selector:string)=>rig.querySelector<HTMLElement>(selector)!;
    function face(parent:HTMLElement,w:number,h:number,transform:string,tint:number) {
      const f=document.createElement('i');
      Object.assign(f.style,{width:w+'px',height:h+'px',left:-w/2+'px',top:-h/2+'px',transform,
        background:'linear-gradient(#fff 0%,hsl(207 21% '+tint+'%) 7%,hsl(207 18% '+(tint-7)+'%) 96%,#a9b4be)'});
      parent.append(f);
    }
    for(const [node,r,h] of [[piece('.viewer-drum'),39,186],[piece('.viewer-stem'),17,30]] as const) {
      for(let i=0;i<48;i++) face(node,2*r*Math.tan(Math.PI/48)+.45,h,
        'rotateY('+i*7.5+'deg) translateZ('+r+'px)',88+11*Math.cos((i+6)*Math.PI/24));
    }
    for(const [node,w,h,d] of [[piece('.viewer-shell'),166,166,30],[piece('.viewer-mount'),66,106,28],
      [piece('.viewer-stand'),142,132,10]] as const) {
      for(let i=0;i<=d;i++) face(node,w,h,'translateZ('+(i-d/2)+'px)',i===0 || i===d?96:78+i*12/d);
    }
  }
  let ready=false;
  const release=horizontalDrag(stage,()=>range.valueAsNumber,360,v=>rotate(((v+540)%360)-180));
  range.addEventListener('input',()=>rotate(range.valueAsNumber));
  function separate(open:boolean) {
    button.setAttribute('aria-pressed',String(open));
    button.querySelector('span')!.textContent=open?'Put together':'Separate parts';
  }
  bindRoomChoice(button,keyboard=>{
    dialog.toggleAttribute('data-pointer',!keyboard);
    separate(button.getAttribute('aria-pressed')!=='true');
  });
  dialog.addEventListener('close',release);
  window.addEventListener('resize',()=>{ if(dialog.open) rotate(range.valueAsNumber); });
  function inspect(model:string|undefined) {
    if(model!=='blinds'&&model!=='hub')return;
    const motor=model==='blinds';
    dialog.dataset.model=model;
    dialog.removeAttribute('data-pointer');
    dialog.querySelector('h3')!.textContent=motor?'SwitchBot Blind Tilt':'SwitchBot Hub 2';
    dialog.querySelector<HTMLAnchorElement>('.studio-review')!.href='/product/'+devices[model]+'/#installation-checks';
    // LiveCatalog owns price, link validation and expiry, even while the dialog is open.
    for(const panel of dialog.querySelectorAll<HTMLElement>('[data-viewer-store]')){
      panel.hidden=panel.dataset.productCardSlug!==devices[model];
    }
    dialog.querySelector('[data-viewer-note]')!.textContent=motor?
      'The motor turns the wand to angle the slats. It does not raise the blind. Check your wand and mounting space.':
      'Place the hub within Bluetooth reach of the blinds. Check 2.4 GHz Wi-Fi and keep the sensor cable away from heat.';
    if(!ready) { geometry(); ready=true; }
    separate(false);
    dialog.showModal();
    dialog.scrollTop=0;
    rotate(-32);
  }
  for(const b of root.querySelectorAll<HTMLButtonElement>('[data-inspect]')) {
    bindRoomChoice(b,()=>inspect(b.dataset.inspect));
  }
  return inspect;
}

import { horizontalDrag } from './scene-gestures';
import { bindRoomChoice } from './room-motion';
import { sceneRoom, type Setup } from './setup-plan';
import { mainChoice } from './room-choices.ts';

// The plan may be saved to a different room, but the artwork never changes
// coordinate systems. A bedside bulb belongs over the bedroom lamp.
const photos = {bedroom:'bedroom',living:'living-room',entry:'entryway'} as const;

export function initScene(root:HTMLElement, state:Setup, persist:()=>void) {
  function el<T extends HTMLElement=HTMLElement>(key:string) { return root.querySelector<T>(key)!; }
  const photo=el('.studio-photo');
  const rail=el<HTMLInputElement>('#scene-value');
  const slider=el('.studio-slider');
  const films=Array.from(photo.querySelectorAll<HTMLImageElement>('img'));
  const shade=el('.studio-night');
  const glow=el('.studio-bloom');
  const fins=photo.querySelectorAll<SVGRectElement>('[data-fin]');
  const roll=photo.querySelector<SVGRectElement>('[data-roll]')!;
  const hem=photo.querySelector<SVGRectElement>('[data-hem]')!;
  const panels=photo.querySelectorAll<SVGPathElement>('[data-panel]');
  const view=photo.querySelector<SVGGElement>('[data-layer=view]')!;
  const trail=photo.querySelector<SVGPathElement>('[data-trail]')!;
  const runner=photo.querySelector<SVGCircleElement>('[data-runner]')!;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const route=el<HTMLButtonElement>('.studio-route');
  const movie=el<HTMLButtonElement>('.studio-movie');
  const lamp=el<HTMLButtonElement>('.studio-lamp');
  const device=el<HTMLButtonElement>('.preview-switch');
  const action=el('[data-preview-label]');
  const volume=photo.querySelector<SVGGElement>('[data-volume]')!;
  const waves=Array.from(volume.querySelectorAll<SVGGElement>('[data-wave]'));
  const airflow=photo.querySelector<SVGGElement>('[data-airflow]')!;
  const breeze=photo.querySelector<SVGGElement>('[data-breeze]')!;
  const shackle=photo.querySelector<SVGPathElement>('[data-shackle]')!;
  const alert=photo.querySelector<SVGGElement>('[data-alert]')!;
  const chime=photo.querySelector<SVGCircleElement>('[data-chime]')!;
  const output=el('output');
  const remembered={voice:55,bedside:72,air:55};
  let locked=false, rings=0;
  let current:Setup['mode']|undefined;
  let cue:Animation|undefined;
  let run:Animation|undefined, line:Animation|undefined, clock:number|undefined;
  let progress=0, on=true;
  const showWindow=()=>state.mode==='movie' || state.mode==='blinds';
  function reading() {
    if (showWindow()) return state.mode==='movie' ? (state.cinema?100:0) : state.tilt;
    if (state.mode==='cleaning') return progress;
    if (state.mode==='camera') return state.angle;
    if (state.mode==='bedside') return state.brightness;
    if (state.mode==='voice' || state.mode==='air') return state.level;
    if (state.mode==='lock' || state.mode==='doorbell') return 0;
    return state.lamp==='switch' ? (on?100:0) : state.brightness;
  }
  function paint() {
    const n=reading();
    rail.value=String(n);
    let value=n+'%';
    if (showWindow()) {
      const movieNight=state.mode==='movie' && state.cinema;
      if(state.fit==='roller') {
        roll.style.transform='translateY('+(-267*(1-n/100))+'px)';
        hem.style.transform='translateY('+(262*n/100)+'px)';
      } else if(state.fit==='curtain') {
        for(const panel of panels) panel.style.transform='scaleX('+(.17+.83*n/100)+')';
      } else if(state.fit!=='other') {
        const tilt='scaleY('+(.09+.91*n/100)+')';
        for (const fin of fins) fin.style.transform=tilt;
      }
      shade.style.opacity=String(movieNight ? .82 : state.fit==='other'?0:n*.005);
      glow.style.opacity=movieNight?'.51':'.08';
      value=n===0?'Open':n===100?'Closed':n+'% closed';
      if(state.fit==='other') value=state.mode==='movie'?(state.cinema?'Dimmed':'Daylight'):'';
    } else if (state.mode==='lighting') {
      shade.style.opacity=String(.87-n*.004);
      glow.style.opacity=String(n/100);
      if(state.lamp==='switch') value=on?'On':'Off';
    } else if (state.mode==='bedside') {
      shade.style.opacity=String(.94-n*.0056);
      glow.style.opacity=String(n/100);
      action.textContent=n?'Turn lamp off':'Turn lamp on';
      if(!n) value='Off';
    } else if (state.mode==='voice') {
      volume.style.opacity=n?'1':'0';
      volume.style.transform='scale('+(.92+n*.0016)+')';
      waves.forEach((wave,i)=>{wave.style.opacity=String(Math.max(.09,Math.min(1,(n-i*25)/16)));});
      action.textContent=n?'Mute preview':'Restore volume';
      if(!n) value='Muted';
    } else if (state.mode==='air') {
      airflow.style.transform='scale('+(.45+n*.0055)+')';
      airflow.style.opacity=n?String(.55+n*.0045):'0';
      action.textContent=n?'Turn fan off':'Turn fan on';
      if(!n) value='Off';
    } else if (state.mode==='lock') {
      shackle.style.transform=locked?'none':'translateY(-7px) rotate(-22deg)';
      value=locked?'Locked':'Unlocked';
      action.textContent=locked?'Unlock door':'Lock door';
    } else if (state.mode==='doorbell') {
      alert.style.opacity=rings?'1':'0';
      action.textContent=rings?'Ring again':'Ring doorbell';
      value=rings?rings+(rings===1?' ring':' rings'):'Ready';
    } else if (state.mode==='camera') {
      // With the lens above the target, a clockwise SVG turn moves it left.
      view.style.transform='rotate('+((50-n)*.72)+'deg)';
      value=n<34?'Left':n>66?'Right':'Center';
    } else {
      if (!run) {
        const len=trail.getTotalLength(), pos=trail.getPointAtLength(n*len/100);
        runner.style.transform='translate('+pos.x+'px,'+pos.y+'px)';
        trail.style.strokeDasharray=String(len);
        trail.style.strokeDashoffset=String(len-n*len/100);
      }
    }
    if(n && (state.mode==='voice'||state.mode==='air'||state.mode==='bedside')) remembered[state.mode]=n;
    rail.setAttribute('aria-valuetext',value);
    if(output.textContent!==value) output.textContent=value;
  }
  // One short physical cue at a time. A drag always owns the SVG directly.
  function playCue() {
    cue?.cancel();
    if(reduced.matches || document.hidden) return;
    if(state.mode==='doorbell' && rings) {
      cue=chime.animate([{transform:'scale(.6)',opacity:1},{transform:'scale(2.4)',opacity:0}],
        {duration:620,easing:'cubic-bezier(.17,.77,.37,1)'});
    } else if(state.mode==='air' && state.level) {
      cue=breeze.animate([{transform:'translateY(46px)',opacity:0},{opacity:1,offset:.25},{transform:'translateY(-30px)',opacity:0}],
        {duration:920,iterations:2,easing:'ease-out'});
    } else if(state.mode==='voice' && state.level) {
      const scale=.92+state.level*.0016;
      cue=volume.animate([{transform:'scale(.88)',opacity:.4},{transform:'scale('+scale+')',opacity:1}],
        {duration:250,easing:'cubic-bezier(.23,1,.32,1)'});
    }
  }
  function stop() {
    if(run) {
      progress=Math.min(100,Math.round(Number(run.currentTime)/32));
      window.clearInterval(clock);
      run.cancel();
      line?.cancel();
      run=undefined;
      if(state.mode==='cleaning') paint();
    }
    route.querySelector('span')!.textContent=reduced.matches?'Show route':progress===100?'Replay route':'Run route';
  }
  function adjust(pct:number) {
    cue?.cancel();
    root.removeAttribute('data-transition');
    stop();
    const n=Math.min(100,Math.max(0,pct));
    if(state.mode==='cleaning') progress=n;
    else if(state.mode==='camera') state.angle=n;
    else if(state.mode==='bedside') state.brightness=n;
    else if(state.mode==='voice'||state.mode==='air') state.level=n;
    else if(state.mode==='lighting') {
      if(state.lamp==='switch') return;
      state.brightness=n;
    } else if(state.mode==='blinds') state.tilt=n;
    else return;
    paint();
  }
  const release=horizontalDrag(photo,reading,100,adjust);
  rail.addEventListener('input',()=>adjust(rail.valueAsNumber));
  rail.addEventListener('change',persist);
  photo.addEventListener('pointerup',event=>{
    if((event.target as Element).closest('.preview-switch')) return;
    persist();
    if(state.mode==='voice'||state.mode==='air') playCue();
  });
  rail.addEventListener('pointerup',playCue);
  bindRoomChoice(device,keyboard=>{
    const mode=state.mode;
    if(mode==='lock') locked=!locked;
    else if(mode==='doorbell') rings++;
    else if(mode==='voice'||mode==='bedside'||mode==='air') {
      const next=reading()?0:remembered[mode];
      if(mode==='bedside') state.brightness=next;
      else state.level=next;
      persist();
    } else return;
    cue?.cancel();
    root.toggleAttribute('data-transition',!keyboard && !reduced.matches);
    paint();
    if(!keyboard) playCue();
  });
  for(const b of slider.querySelectorAll<HTMLButtonElement>('[data-bound]'))
    bindRoomChoice(b,()=>{adjust(Number(b.dataset.bound));persist();});
  bindRoomChoice(route,keyboard=>{
    if(run) return stop();
    if(reduced.matches || keyboard) {
      progress=progress===100?0:100; paint();
      route.querySelector('span')!.textContent=progress?'Reset route':'Show route';
      return;
    }
    if(progress===100) progress=0;
    route.querySelector('span')!.textContent='Pause';
    // Hand the route to the browser. Only the numeric readout needs a timer.
    const len=trail.getTotalLength();
    const points=Array.from({length:101},(_,i)=>{
      const p=trail.getPointAtLength(i*len/100);
      return {transform:'translate('+p.x+'px,'+p.y+'px)'};
    });
    run=runner.animate(points,{duration:3200,fill:'both'});
    line=trail.animate([{strokeDashoffset:String(len)},{strokeDashoffset:'0'}],{duration:3200,fill:'both'});
    run.currentTime=line.currentTime=progress*32;
    const playback=run;
    clock=window.setInterval(()=>{
      progress=Math.round(Number(playback.currentTime)/32);
      paint();
    },90);
    run.onfinish=()=>{if(run===playback) stop();};
  });
  function toggle(e:MouseEvent) {
    root.toggleAttribute('data-transition',e.detail>0);
    if(state.mode==='movie') state.cinema=!state.cinema;
    else on=!on;
    setLabels();
    paint();
    persist();
  }
  function setLabels() {
    movie.querySelector('span')!.textContent=state.cinema?'Restore daylight':'Start movie night';
    lamp.querySelector('span')!.textContent=on?'Turn lamp off':'Turn lamp on';
    const remote=state.control==='remote';
    const inspect=el('.studio-turn');
    inspect.hidden=!showWindow() || !['unknown','wand'].includes(state.fit);
    inspect.dataset.inspect=remote?'hub':'blinds';
    inspect.querySelector('span')!.textContent=remote?'Hub 2 · 3D':'Blind Tilt · 3D';
    el('.studio-stamp').hidden=!inspect.hidden;
    el('.studio-stamp span').textContent=state.mode==='voice'?'Speaker example':
      showWindow()?(state.fit==='roller'?'Shade preview':state.fit==='curtain'?'Curtain preview':'Example only'):'Example room';
  }
  movie.addEventListener('click',toggle);
  lamp.addEventListener('click',toggle);
  document.addEventListener('visibilitychange',()=>{ if(document.hidden) { cue?.cancel(); stop(); release(); } });
  reduced.addEventListener('change',()=>{cue?.cancel(); stop();});
  function checkPhoto() {
    el('.studio-no-photo').hidden=!films.some(f=>!f.hidden && f.complete && !f.naturalWidth);
  }
  films.forEach(img=>{ img.addEventListener('load',checkPhoto); img.addEventListener('error',checkPhoto); });
  function refresh() {
    release();
    stop();
    root.removeAttribute('data-transition');
    const {mode,lamp:kind}=state;
    const room=photos[sceneRoom[mode]];
    const changed=current!==mode;
    if(changed) { cue?.cancel(); locked=false; rings=0; current=mode; }
    films.forEach(img=>{ img.hidden=img.dataset.studioPhoto!==room; });
    checkPhoto();
    const binary=mode==='lighting' && kind==='switch';
    const entry=mode==='lock'||mode==='doorbell';
    device.hidden=!entry && mode!=='voice' && mode!=='air' && mode!=='bedside';
    for(const icon of device.querySelectorAll<HTMLElement>('[data-preview-icon]')) icon.hidden=icon.dataset.previewIcon!==mode;
    if(entry) output.setAttribute('aria-live','polite');
    else output.removeAttribute('aria-live');
    route.hidden=mode!=='cleaning';
    movie.hidden=mode!=='movie';
    lamp.hidden=!binary;
    slider.hidden=binary || entry || mode==='movie' || (showWindow() && state.fit==='other');
    photo.dataset.draggable=String(!slider.hidden);
    root.dataset.tone=mode==='bedside'||(kind==='color' && mode==='lighting')?state.tone:mode==='movie'?'blue':'amber';
    root.dataset.control=state.fit==='other'?'near':state.control;
    const [name,min,max,hint]={
      roller:['Shade height','Open','Closed','Drag across the photo to raise or lower a replacement shade.'],
      curtain:['Curtain position','Open','Closed','Slide to move the panels along the track. This example uses two panels.'],
      other:['Check your hardware','','','We can’t simulate this mechanism. Choose a replacement to preview it.'],
      blinds:['Drag to tilt','Open','Closed','Slide across the photo or use the control below it.'],
      lighting:binary?['Lamp power','','','A plug can switch power. It cannot dim a bulb.']:
        ['Brightness','Dark','Bright','Drag to preview the light on the wall.'],
      movie:['Movie night','','','See the blinds close and the light dim together.'],
      voice:['Volume preview','Mute','Max','Drag to change the sound waves. This demo stays silent.'],
      bedside:['Bedside brightness','Off','Bright','Drag to dim the bedside lamp. Colors are illustrative.'],
      air:['Fan preview','Off','High','Drag to change the airflow illustration. It doesn’t measure air quality.'],
      lock:['Lock preview','','','Tap the lock on the door to try it. This is a simulation.'],
      doorbell:['Doorbell preview','','','Tap the bell to see a silent alert. No video is recorded.'],
      camera:['Viewing direction','Left','Right','Illustrative coverage only. Aim the camera by hand.'],
      cleaning:['Cleaning path','Start','End','Play the route or drag to inspect the floor plan.'],
    }[mode==='blinds' && (state.fit==='curtain' || state.fit==='roller' || state.fit==='other') ? state.fit : mode];
    shade.style.opacity='0';
    glow.style.opacity='0';
    el('.studio-dial label').textContent=name;
    el('[data-bound="0"]').textContent=min;
    el('[data-bound="100"]').textContent=max;
    const selection=mode==='voice'?mainChoice(state):undefined;
    const display=selection==='nest'?'Nest Hub':selection==='display'?'Echo Show':undefined;
    el('[data-scene-hint]').textContent=display
      ? 'Your pick is the '+display+' display. The speaker shows volume only. Drag for a silent preview.'
      : mode==='movie' && state.fit==='other'?'Only the lamp changes with this hardware.':hint;
    setLabels();
    paint();
    if(changed && !root.querySelector(':focus-visible')) playCue();
  }
  return { refresh, reset(){ progress=0; on=true; locked=false; rings=0; cue?.cancel(); } };
}

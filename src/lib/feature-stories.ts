// Only a deliberate visit to a model or setup crosses into the shopping flow.
// Showing another story must never modify a room, shortlist, budget or fit check.
export function setupStories(root:HTMLElement){
  const slides=Array.from(root.querySelectorAll<HTMLElement>('[data-story]'));
  const choices=Array.from(root.querySelectorAll<HTMLButtonElement>('[data-story-index]'));
  const toggle=root.querySelector<HTMLButtonElement>('[data-story-toggle]')!;
  const controls=root.querySelector<HTMLElement>('.story-controls')!;
  const status=root.querySelector<HTMLElement>('[data-story-status]')!;
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  if(slides.length<2 || slides.length!==choices.length)return;

  const prepareArt = (index: number) => {
    const slide = slides[index];
    if (slide.dataset.artReady) return;
    slide.dataset.artReady = 'true';
    slide.querySelector('img')!.loading = 'eager';
  };
  slides[0].dataset.artReady = 'true';
  let current=0;
  let timer:number|undefined;
  let visible=false,hover=false,finished=0;
  let playing=!reduce.matches && !document.hidden && !location.hash;
  let progress:Animation|undefined;
  const duration=7600;
  const consentBanner=document.querySelector<HTMLElement>('[data-consent-banner]');
  const available=(index:number)=>{
    const img=slides[index].querySelector('img')!;
    return !img.complete || img.naturalWidth>0;
  };
  function schedule(){
    window.clearTimeout(timer);
    progress?.cancel();
    const run=playing && visible && !hover && !document.hidden && (!consentBanner || consentBanner.hidden);
    toggle.setAttribute('aria-label',playing?'Pause slideshow':'Play slideshow');
    toggle.dataset.paused=String(!playing);
    root.dataset.running=String(run);
    if(!run)return;
    prepareArt((current + 1) % slides.length);
    if(!reduce.matches)progress=choices[current].querySelector('i')?.animate(
      [{transform:'scaleX(0)'},{transform:'scaleX(1)'}],{duration,fill:'forwards'});
    timer=window.setTimeout(()=>{
      if(++finished>=slides.length)playing=false;
      display(current+1,false);
    },duration);
  }
  function pause(){
    playing=false;
    schedule();
  }
  function display(next:number,user=true){
    if(user)playing=false;
    const index=(next+slides.length)%slides.length;
    prepareArt(index);
    const previous=slides[current];
    if(current!==index && (user || available(index))){
      root.dataset.changed = 'true';
      current=index;
      const slide=slides[current];
      previous.inert=true;
      previous.setAttribute('aria-hidden','true');
      slide.inert=false;
      slide.setAttribute('aria-hidden','false');
      choices.forEach((choice,i)=>choice.setAttribute('aria-pressed',String(i===current)));
      if(user)status.textContent=slide.getAttribute('aria-label')??'';
    }else if(!available(index))playing=false;
    schedule();
  }
  choices.forEach((b,i)=>{
    b.addEventListener('pointerenter',()=>prepareArt(i),{once:true});
    b.addEventListener('focus',()=>prepareArt(i),{once:true});
    b.addEventListener('click',()=>display(i));
  });
  for(const arrow of root.querySelectorAll<HTMLButtonElement>('[data-step]')){
    arrow.addEventListener('click',()=>display(current+Number(arrow.dataset.step)));
  }
  controls.addEventListener('keydown',e=>{
    if(e.altKey || e.ctrlKey || e.metaKey || e.shiftKey)return;
    const next=({ArrowLeft:current-1,ArrowRight:current+1,Home:0,End:slides.length-1} as Record<string,number>)[e.key];
    if(typeof next!=='number')return;
    e.preventDefault();
    display(next);
    choices[current].focus({preventScroll:true});
  });
  // Focus on the toggle itself must not turn a pause click into a play click.
  root.addEventListener('focusin',e=>{
    if(e.target!==toggle || toggle.matches(':focus-visible'))pause();
  });
  toggle.addEventListener('click',()=>{
    playing=!playing;finished=0;hover=false;schedule();
  });
  root.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'){hover=true;schedule();}});
  root.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse'){hover=false;schedule();}});
  let touch:{id:number;x:number;y:number}|undefined;
  root.addEventListener('pointerdown',e=>{
    if((e.target as Element).closest('button,a')){
      if(!(e.target as Element).closest('[data-story-toggle]'))pause();
      return;
    }
    pause();
    if(!e.isPrimary || e.button!==0){touch=undefined;return;}
    touch={id:e.pointerId,x:e.clientX,y:e.clientY};
  });
  root.addEventListener('pointercancel',()=>touch=undefined);
  root.addEventListener('pointerup',e=>{
    if(!touch || e.pointerId!==touch.id)return;
    const dx=e.clientX-touch.x,dy=e.clientY-touch.y;
    touch=undefined;
    if(Math.abs(dx)>48 && Math.abs(dx)>Math.abs(dy)*1.6)display(current+(dx<0?1:-1));
  });
  reduce.addEventListener('change',()=>{if(reduce.matches)pause();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
  const observer=new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting && entry.intersectionRatio>=.35;
    schedule();
  },{threshold:[0,.35]});
  observer.observe(root);
  if(consentBanner)new ResizeObserver(schedule).observe(consentBanner);
  controls.hidden=false;
  toggle.hidden=false;
  schedule();
}

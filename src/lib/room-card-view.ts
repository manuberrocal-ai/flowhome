import {roomCard} from './room-card.ts';
import type {Setup} from './setup-plan.ts';

// Each panel keeps its original prompts when returning to the first choice.
// Model names, illustrations and IDs come only from compiled studio rows.
export function roomCardView(hero:HTMLElement,rows:HTMLElement[],sync:()=>void){
  const panels=new Map(Array.from(hero.querySelectorAll<HTMLElement>('[data-room-panel]'),panel=>{
    const name=panel.querySelector<HTMLElement>('.v4-dock-label')!;
    const title=panel.querySelector<HTMLElement>('h2')!;
    const note=panel.querySelector<HTMLElement>('.room-fit > p')!;
    const link=panel.querySelector<HTMLAnchorElement>('.v4-model-preview')!;
    const thumb=link.querySelector('img')!;
    const button=panel.querySelector<HTMLButtonElement>('.room-save')!;
    const original={slug:button.dataset.slug,label:name.textContent,title:title.textContent,
      note:note.textContent,guide:panel.dataset.guide!,action:panel.dataset.action!};
    return [panel.dataset.roomPanel!,{panel,name,title,note,link,thumb,button,original}] as const;
  }));
  const primary=hero.querySelector<HTMLAnchorElement>('[data-task-link]')!;
  const depth=hero.querySelector<HTMLElement>('.room-depth')!;
  function render(s:Setup){
    const elements=panels.get(s.mode);
    if(!elements)return;
    const {panel,name,title,note,link,thumb,button,original}=elements;
    const next=roomCard(s);
    const row=next.primary && rows.find(row=>row.dataset.studioItem===next.primary);
    const {asin,productCardSlug:slug,name:model,category,thumb:image}=row?.dataset??{};
    const hasProfile=!!(next.profile && row && asin && slug && image && model && category);
    const label=slug && slug===original.slug?original.label:model;
    title.textContent=next.title||original.title;
    note.textContent=next.note||original.note;
    name.textContent=label||'Setup check';
    panel.dataset.activeSlug=slug??'';
    panel.dataset.guide=next.guide||original.guide;
    panel.dataset.action=next.action||original.action;
    panel.toggleAttribute('data-plan-only',!hasProfile);
    button.disabled=!hasProfile;
    button.hidden=!hasProfile;
    if(hasProfile){
      const url='/product/'+slug+'/';
      if(button.dataset.slug!==slug){
        Object.assign(button.dataset,{asin,slug,productSlug:slug,name:model,category,image,url});
        thumb.removeAttribute('srcset');
        thumb.src=image;
        thumb.alt=row.querySelector('img')!.alt;
        sync();
      }
      link.href=url;
      link.setAttribute('aria-label','View details for '+label);
    }else{
      // A CJ-only choice cannot inherit an Amazon identity, even in a hidden
      // button or if its current offer expires during the visit.
      for(const attr of ['asin','slug','productSlug','name','category','image','url'])delete button.dataset[attr];
      thumb.removeAttribute('srcset');
      thumb.removeAttribute('src');
      thumb.alt='';
      link.removeAttribute('href');
      link.removeAttribute('aria-label');
      const icon=panel.querySelector('[data-plan-icon]')!;
      const art=row?.querySelector('.studio-model svg')??hero.querySelector('[data-room-next="'+s.mode+'"] svg');
      if(art)icon.replaceChildren(art.cloneNode(true));
    }
    if(hero.dataset.task===s.mode){
      depth.style.backgroundImage=hasProfile?'url("'+image+'")':'none';
      primary.setAttribute('href',panel.dataset.guide);
      primary.firstChild!.textContent=panel.dataset.action;
    }
  }
  return render;
}

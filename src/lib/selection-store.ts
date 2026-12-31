import {approvedDestination,isSearchOnly} from './amazon-options.ts';

type Selection={slug?:string;asin?:string};
export function selectionLabel(model:Selection,offer:Selection,href:string){
  if(!model.slug || !model.asin || model.asin!==offer.asin || model.slug!==offer.slug ||
     !href || approvedDestination(model)!==href)return;
  return isSearchOnly(model)?'Search Amazon':'Price on Amazon';
}

// The studio owns all eligibility decisions. Never synthesize an offer or
// leave the previous device's link behind while the selection changes.
export function updateSelectionStore(hero:HTMLElement,studio:HTMLElement,mode:string,blocked:boolean){
  const target=hero.querySelector<HTMLElement>('[data-selection-store]');
  if(!target)return;
  const panel=hero.querySelector<HTMLElement>('[data-room-panel][aria-hidden="false"]');
  const save=panel?.querySelector<HTMLElement>('.room-save');
  const selector=mode==='camera'
    ? '[data-camera-store][data-quick]:not([hidden]) a[data-camera-buy]:not([hidden])'
    : '[data-room-direct]:not([hidden]) [data-direct-link] a';
  const source=studio.querySelector<HTMLAnchorElement>(selector+'[data-fh-amazon-cta]');
  const slug=panel?.dataset.activeSlug;
  const fit=hero.querySelector<HTMLElement>('[data-selection-fit]');
  if(fit){
    if(!slug || fit.dataset.mode!==mode || fit.dataset.slug!==slug ||
       hero.dataset.task!==mode || studio.querySelector<HTMLElement>('.room-check')?.hidden)fit.hidden=true;
    if(!fit.hidden)fit.querySelector<HTMLInputElement>('input')!.checked=
      !!studio.querySelector<HTMLInputElement>('[data-room-check]')?.checked;
    for(const label of hero.querySelectorAll<HTMLElement>('[data-launch-label]')){
      const text=fit.hidden?'Check fit & price':'Full setup';
      if(label.textContent!==text)label.textContent=text;
    }
  }
  const label=source && selectionLabel(
    {slug,asin:save?.dataset.asin},
    {slug:source.dataset.productSlug,asin:source.dataset.asin},source.href);
  if(blocked || !slug || panel?.dataset.roomPanel!==mode || hero.dataset.task!==mode ||
    panel.hasAttribute('data-plan-only') || !save || save.dataset.productSlug!==slug ||
    !source || !label || source.hidden){
    target.hidden=true;
    target.replaceChildren();
    return;
  }
  if(target.firstElementChild?.getAttribute('href')!==source.href){
    const link=source.cloneNode(false) as HTMLAnchorElement;
    link.removeAttribute('id');
    link.className='selection-store-link';
    link.dataset.ctaPosition='home_selection';
    link.textContent=label+' ↗';
    link.setAttribute('aria-label',label+' for '+save.dataset.name+' (opens in a new tab)');
    target.replaceChildren(link);
  }
  target.hidden=false;
}

import { getCartStore } from './cart-store.js';
import { checkModel, currentLimits } from './shopping-guard.ts';
import { fitHold, floorKey, readFit, watchFitStorage, wandSlug } from './fit-memory.ts';
import { garage } from './garage-fit.ts';
import type { Limits } from './shopping-limits.ts';

// Keep the original seller URL, disclosure, tracking and expiration logic
// owned by the component. A replacement link must pass a fresh check.
const merchant = 'a[data-product-slug]:is([rel~=sponsored],[data-fh-amazon-cta],[data-fh-track="retailer_click"])';
const message = '[data-limit-message]';

export function bindShoppingActions() {
  const store=getCartStore();
  watchFitStorage();
  const getLinks=()=>document.querySelectorAll<HTMLAnchorElement>(merchant);
  let returnTo: HTMLElement | undefined;
  let savedAsin: string | undefined;
  function review(button: HTMLElement) {
    const bar=document.querySelector<HTMLElement>('[data-limits]:not([hidden])');
    const details=bar?.querySelector('details');
    if(!bar || !details)return;
    returnTo=button.closest<HTMLElement>('[data-asin].flow-cart-page-item,li,article,[data-catalog-item],td') ?? button.parentElement ?? button;
    savedAsin=returnTo.dataset.asin;
    details.open=true;
    const back=bar.querySelector<HTMLButtonElement>('[data-limit-return]');
    if(back)back.hidden=false;
    bar.scrollIntoView({block:'center',behavior:'instant'});
    details.querySelector('summary')?.focus({preventScroll:true});
  }
  function resume(button: HTMLElement) {
    const details=button.closest('details');
    if(details)details.open=false;
    button.hidden=true;
    const saved=savedAsin && document.querySelector<HTMLElement>('.flow-cart-page-item[data-asin="'+CSS.escape(savedAsin)+'"]');
    const target=returnTo?.isConnected ? returnTo : saved || document.querySelector<HTMLElement>('[data-cart-page-items]') || document.querySelector('main');
    returnTo=undefined;
    target?.scrollIntoView({block:'center',behavior:'instant'});
    target?.querySelector<HTMLElement>('a[href]:not([data-fit-held]),button:not([hidden])')?.focus({preventScroll:true});
  }
  function update(link:HTMLAnchorElement,limits?:Limits) {
    const next=link.nextElementSibling;
    const existing=next?.matches(message)?next:null;
    const hold=fitHold(link.dataset.productSlug!);
    const active=!!(limits || hold) && !!link.getAttribute('href') && !link.hidden;
    const fit=active?checkModel(link.dataset.productSlug!,limits,!!link.closest('[data-wand-bridge]')):undefined;
    const held=!!fit?.blocked;
    link.toggleAttribute('data-fit-held',held);
    // The quiz and the studio already explain pending prices in context.
    const pending=!held && limits?.cap && active && !link.closest('#quiz-results,#studio')
      ? fit?.message || (link.hasAttribute('data-fh-amazon-cta') ? 'Check this listing against $'+limits.cap+'.' : '') : '';
    const note=hold && (location.pathname===hold.path.split('#')[0])?'':held?fit!.message:pending;
    if(!note){existing?.remove();return;}
    if(existing?.getAttribute('data-limit-message')===note)return;
    const warning=document.createElement('span');
    warning.dataset.limitMessage=note;
    warning.className=held?'shopping-fit-note':'shopping-price-note';
    warning.textContent=note;
    if(hold){
      const finish=document.createElement('a');
      finish.href=hold.path;
      finish.textContent=hold.action;
      finish.className='underline';
      warning.append(' ',finish);
    }else if(held && !link.closest('#quiz-results')){
      const edit=document.createElement('button');
      edit.type='button';
      edit.dataset.reviewLimits='';
      edit.textContent='Review preferences';
      warning.append(' ',edit);
    }
    if(existing)existing.replaceWith(warning);
    else link.after(warning);
  }
  let active=false;
  function refresh() {
    const limits=currentLimits();
    const needed=!!(limits||readFit(floorKey)||fitHold(garage.slug)||fitHold(wandSlug));
    if(!active && !needed)return;
    active=needed;
    // Studio controls are reused when a seller link becomes an internal
    // specification link. Re-enable it as soon as its merchant role is gone.
    for(const old of document.querySelectorAll('a[data-fit-held]')){
      if(!old.matches(merchant))old.removeAttribute('data-fit-held');
    }
    for(const old of document.querySelectorAll(message)) {
      if(!old.previousElementSibling?.matches(merchant))old.remove();
    }
    for(const link of getLinks())update(link,limits);
  }
  function intercept(event:Event) {
    if(!(event.target instanceof Element))return;
    if(event.type==='click'){
      const button=event.target.closest<HTMLElement>('[data-review-limits]');
      if(button){review(button);return;}
      const back=event.target.closest<HTMLElement>('[data-limit-return]');
      if(back){resume(back);return;}
    }
    const link=event.target.closest<HTMLAnchorElement>(merchant);
    if(!link)return;
    const limits=currentLimits();
    if(!checkModel(link.dataset.productSlug!,limits,!!link.closest('[data-wand-bridge]')).blocked)return;
    event.preventDefault();
    event.stopImmediatePropagation();
    update(link,limits);
    link.nextElementSibling?.querySelector<HTMLElement>('[data-review-limits]')?.focus();
  }
  // Capture before the analytics listener. This also covers a synchronous
  // click on a newly inserted merchant link before the observer has run.
  for(const name of ['click','auxclick','contextmenu'])window.addEventListener(name,intercept,true);
  document.addEventListener('flowhome:limits',refresh);
  document.addEventListener('flowhome:fit',refresh);
  document.addEventListener('flowhome:offers',refresh);
  window.addEventListener('pageshow',refresh);
  store.subscribe(refresh);
  const changed=(node:Node)=>node instanceof Element &&
    (node.matches(merchant) || !!node.querySelector(merchant));
  new MutationObserver(entries=>{
    if(!active)return;
    for(const entry of entries){
      if(entry.type==='attributes' ? entry.target instanceof Element && (entry.target.matches(merchant) ||
        entry.target.matches('a[data-fit-held]')) : [...entry.addedNodes,...entry.removedNodes].some(changed)){
        refresh();
        break;
      }
    }
  }).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['href','data-product-slug','rel','hidden','data-wand-bridge']});
  refresh();
}

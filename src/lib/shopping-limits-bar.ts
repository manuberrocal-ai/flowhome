import {describeLimits,editLimits,limitsFromQuiz,saveLimits,type Limits} from './shopping-limits.ts';

export function limitsBar(node:HTMLElement,space:()=>string,changed:(next?:Limits)=>void) {
  const get=<T extends HTMLElement=HTMLElement>(selector:string)=>node.querySelector<T>(selector)!;
  const edit=get<HTMLDetailsElement>('details');
  const system=get<HTMLSelectElement>('[data-limit-system]');
  const cap=get<HTMLSelectElement>('[data-limit-unit]');
  const effort=get<HTMLSelectElement>('[data-limit-effort]');
  const status=get('[data-limit-status]');
  let current:Limits|undefined;
  function update(next?:Limits,message='',blocked=false) {
    current=next;
    node.hidden=!next;
    node.toggleAttribute('data-limit-conflict',blocked);
    status.textContent=message;
    status.hidden=!message;
    if(!next) {edit.open=false;return;}
    get('[data-limit-label]').textContent=describeLimits(next);
    system.value=next.system;
    // Preserve a precise limit supplied by search when editing other fields.
    const amount=String(next.cap);
    for(const option of cap.querySelectorAll<HTMLOptionElement>('option[data-custom-cap]'))if(option.value!==amount)option.remove();
    if(!Array.from(cap.options).some(option=>option.value===amount)){
      const option=new Option('$'+amount,amount);
      option.dataset.customCap='';
      cap.add(option);
    }
    cap.value=amount;
    effort.value=next.effort;
  }
  function commit(next?:Limits) {
    const target=node.dataset.limits==='studio' && /^#studio(?:-[a-z]+){0,5}$/.test(location.hash)?location.hash:'';
    const saved=target?saveLimits(space(),next,target):editLimits(space(),next);
    if(!saved){
      update(current,'This tab can’t save your change. Check browser storage.');
      return;
    }
    changed(next);
    document.dispatchEvent(new Event('flowhome:limits'));
    if(!next)document.querySelector<HTMLElement>('#studio-heading,#product-profile-name,.flow-cart-page h1')?.focus({preventScroll:true});
  }
  edit.addEventListener('change',()=>commit(limitsFromQuiz(system.value,Number(cap.value),effort.value)));
  get('[data-limit-clear]').addEventListener('click',()=>commit());
  edit.addEventListener('keydown',event=>{
    if(event.key==='Escape'){edit.open=false;get('summary').focus();}
  });
  return {update,commit};
}

// Internal navigation only. A blocked storage write must not send a shopper
// from the quiz to a configurator without their selected constraints.
export function bindQuizHandoff(space:()=>string,ready:()=>boolean,quizLimits:()=>Limits|undefined,limitError:HTMLElement){
    document.addEventListener('click',event=>{
      if(event.defaultPrevented || event.button!==0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)return;
      if(!ready())return;
      const link=event.target instanceof Element?event.target.closest<HTMLAnchorElement>('a'):null;
      if(!link || link.origin!==location.origin)return;
      const demo=link.pathname==='/' && link.hash.startsWith('#studio');
      if(link.pathname==='/quiz/' && !demo)return;
      link.referrerPolicy='no-referrer';
      const limits=quizLimits();
      if(!saveLimits(space(),limits,demo?link.hash:'') && limits){
        event.preventDefault();
        limitError.hidden=false;
        limitError.focus();
      }
    });
}

import {readCatalog,suggestedRoom} from './catalog-return';
import { updateSelectionStore } from './selection-store.ts';
import { getCartStore } from './cart-store.js';
import { syncProductButtons } from './cart-client.js';
import { offerFor, storeLinkFor } from './local-offers';
import { shadeWidth } from './purchase-path';
import { budget, checkBudget, budgetOption, formatSum, systemNames, modes, planFor, readSetup, type PlanItem, type Mode, type Setup,
  roomNames, needsFit, needsBridge, needsMeasure, measureText, publicPlanFragment, readPlanFragment, readWindowLink } from './setup-plan';
import { savedPlans,storeRoom,units,undoRoomChange,sameTask,planFromHash } from './home-plans';
import { trackEvent } from './analytics';
import { initViewer, previewModel } from './scene-gestures';
import { initScene } from './studio-scene';
import { bindRoomChoice } from './room-motion';
import { sceneRoom,switchTask,taskNames,taskPrices,usesTapoCard } from './setup-plan';
import { roomShopping } from './room-shopping';
import { roomPreset } from './room-routes';
import { limitsFromQuiz, readLimits, saveLimits, type Limits } from './shopping-limits';
import { carryTaskSystem, checkTask, isWandBridge } from './shopping-guard';
import { limitsBar } from './shopping-limits-bar';
import { roomCardView } from './room-card-view';

export function initStudio(root:HTMLElement) {
  // The stage's room images and SVG layers are inert until the planner is needed.
  const sceneTemplate = root.querySelector<HTMLTemplateElement>('template[data-studio-scene]');
  sceneTemplate?.replaceWith(sceneTemplate.content);
  const store=getCartStore();
  let namespace=store.getNamespace();
  const key=()=> 'flowhome:studio:v1:'+namespace;
  let hasDraft=false;
  function load() {
    try {
      const draft=localStorage.getItem(key());
      hasDraft=!!draft;
      return readSetup(JSON.parse(draft || 'null'));
    }
    catch { hasDraft=false; return readSetup(null); }
  }
  const state=load();
  const drafts=new Map<Mode,Setup>();
  const initial=()=>readSetup({mode:'cleaning',room:'living'});
  if(!hasDraft) Object.assign(state,initial());
  let limits=readLimits(namespace,location.hash);
  const bar=limitsBar(el('[data-limits]'),()=>namespace,(next?:Limits)=>{
    const system=next?.system==='smartthings'?'any':next?.system??'any';
    if(system!==state.system || limits?.system!==next?.system){
      Object.assign(state,readSetup({...state,system,checked:false,extras:[]}));
    }
    limits=next;
    clearFeedback();
    render();
  });
  let started=false;
  function start() {
    if(!started) started=trackEvent('setup_start',{page_type:'home'});
  }
  // A 3D preview (including its close button) isn't a configuration choice.
  root.addEventListener('click',e=>{
    if(e.target instanceof Element && e.target.closest('.studio-viewer,[data-inspect]'))return;
    start();
  },{capture:true});
  function persist() {
    // A quiz is temporary. Don't replace the visitor’s existing device draft
    // or serialize quiz preferences. Explicitly saved room plans are separate.
    if(limits)return;
    hasDraft=true;
    root.dataset.planFragment=publicPlanFragment(state);
    try { localStorage.setItem(key(),JSON.stringify(state)); }
    catch { /* The controls keep working without browser storage. */ }
  }
  function el<T extends HTMLElement=HTMLElement>(selector:string) { return root.querySelector<T>(selector)!; }
  const rows=Array.from(root.querySelectorAll<HTMLElement>('[data-studio-item]'));
  function step(name:string, item?:PlanItem) {
    const slug=item && rows.find(row=>row.dataset.studioItem===item)?.dataset.productCardSlug;
    trackEvent(name,{page_type:'home',setup_task:state.mode,...(slug?{product_slug:slug}:{})});
  }
  const hero=document.querySelector<HTMLElement>('[data-room-explorer]')!;
  const reflectSelection=roomCardView(hero,rows,()=>syncProductButtons(store.getItems()));
  function reflectLighting() {
    const light=state.mode==='lighting'?state:drafts.get('lighting')??state;
    hero.dataset.studioLight=light.lamp;
    hero.dataset.studioTone=light.lamp==='color'?light.tone:'amber';
    document.dispatchEvent(new CustomEvent('flowhome:studio-light',{detail:light.lamp}));
  }
  const save=el<HTMLButtonElement>('.studio-save');
  const message=el('.studio-feedback');
  const fit=el<HTMLSelectElement>('[data-fit]');
  const scene=initScene(root,state,persist);
  const inspect=initViewer(root);
  const viewer=el<HTMLDialogElement>('.studio-viewer');
  viewer.addEventListener('close',()=>{
    if(!viewer.open && previewModel(location.hash))
      history.replaceState(history.state,'','#studio');
  });
  let undo:{before?:Setup;after:Setup}|undefined;
  const cardOwned=el<HTMLInputElement>('[data-card-owned]');
  cardOwned.addEventListener('change',()=>choose('cardOwned',cardOwned.checked));
  const keepLabel=el('[data-keep] span');
  const undoButton=el<HTMLButtonElement>('[data-undo]');
  const trim=el<HTMLButtonElement>('[data-trim]');
  const untrim=el<HTMLButtonElement>('[data-untrim]');
  const review=el<HTMLButtonElement>('[data-to-plan]');
  let alternative:ReturnType<typeof budgetOption>;
  let restore:Pick<Setup,'windows'|'control'>|undefined;
  review.addEventListener('click',()=>{
    step('setup_review',planFor(state).items[0]);
    el('[data-summary-title]').focus({preventScroll:true});
    // Place the summary before the next tap. Smooth scrolling here moves
    // optional product buttons under the pointer during a quick second tap.
    el('.studio-checkout').scrollIntoView({block:'start',behavior:'instant'});
  });
  const measured=el<HTMLInputElement>('[data-measured]');
  const ceiling=el<HTMLInputElement>('[data-ceiling]');
  const width=el<HTMLInputElement>('[data-shade-width]');
  el('[data-jump-budget]').addEventListener('click',ev=>{
    ev.preventDefault();
    ceiling.focus({preventScroll:true});
    el('#studio-budget').scrollIntoView({block:'start',behavior:'instant'});
  });
  width.addEventListener('input',()=>{
    // Measurements stay on this screen. Editing invalidates the previous fit.
    if(state.measured){state.measured=false;measured.checked=false;persist();}
    syncList();
    reflectSelection(state);
  });
  function checkShade(){
    const roller=needsMeasure(state)&&state.fit==='roller';
    el('[data-shade-size]').hidden=!roller;
    if(!roller){width.value='';measured.disabled=false;return false;}
    const result=shadeWidth(width.value,width.validity.valid);
    const mismatch=result==='invalid'||result==='outside';
    measured.disabled=mismatch;
    el('[data-measure] span').textContent='I checked the 22.8–31.5 in width, drop and mount for each shade.';
    el('#width-result').textContent={
      invalid:'Enter a positive width in inches.',
      outside:'Size S won’t fit this width. Choose another size at the store.',
      empty:'Size S fits widths from 22.8 to 31.5 in. Enter your width to check it.',
      matches:'Width matches size S. Check the drop and mount too.'
    }[result];
    width.setAttribute('aria-invalid',String(mismatch));
    el('[data-other-size]').hidden=result!=='outside';
    el('[data-fit-prompt]').hidden=mismatch||!needsFit(state);
    return mismatch;
  }
  function itemLimits(row:HTMLElement){
    const offer=quoteFor(row);
    return {
      slug:row.dataset.productCardSlug??'',
      systems:row.dataset.allowedSystems,
      effort:row.dataset.setupEffort,
      price:offer?.currency==='USD'?offer.price:undefined,
    };
  }
  const activeLimits=()=>limits??readLimits(namespace);
  function openProfile(event:MouseEvent) {
    if(event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)return;
    const link=event.target instanceof Element?event.target.closest<HTMLAnchorElement>('a[href]'):null;
    if(!link || link.origin!==location.origin || !link.pathname.startsWith('/product/'))return;
    if(link.closest('[data-room-panel]') && hero.dataset.task!==state.mode)return;
    if(carryTaskSystem(namespace,state.system))return;
    event.preventDefault();
    const warning=el('[data-limit-warning]');
    warning.textContent='Review your system and tab preferences before opening this model. Check browser storage if the problem continues.';
    warning.hidden=false;
    warning.scrollIntoView({block:'center'});
  }
  root.addEventListener('click',openProfile);
  if(!root.contains(hero))hero.addEventListener('click',openProfile);
  const matches=(row:HTMLElement)=>!checkTask(state,[itemLimits(row)],activeLimits()).blocked;
  const shopping=roomShopping(root,state,rows,quoteFor,choose,matches);
  el('[data-task-system]').addEventListener('click',()=>{
    if(activeLimits()){
      const edit=el<HTMLDetailsElement>('[data-limits] details');
      edit.open=true;
      edit.querySelector<HTMLElement>('summary')!.focus();
    } else el('[data-system]').focus();
  });
  function clearFeedback() {
    restore=undefined;
    untrim.hidden=true;
    el('[data-kept]').textContent='';
    undoButton.hidden=true;
    undo=undefined;
  }
  function selectedRows() { return rows.filter(row=>!row.hidden); }
  function quoteFor(row:HTMLElement) {
    const slot=row.querySelector<HTMLElement>('[data-local-offer]')!;
    return offerFor({slug:row.dataset.productCardSlug!,brand:slot.dataset.offerBrand,model:slot.dataset.offerModel});
  }
  function previewOptions() {
    const detail=el('[data-unit-preview]');
    detail.hidden=true;
    if(!needsMeasure(state)) return;
    const item=state.fit==='wand'?'blinds':state.fit;
    const offer=quoteFor(el('[data-studio-item='+item+']'));
    if(offer?.currency==='USD' && (needsFit(state) || item==='roller')) {
      const label=offer.pack?.startsWith(offer.model||offer.name)?offer.pack:[offer.model||offer.name,offer.pack].filter(Boolean).join(' · ');
      detail.textContent=label+' · '+formatSum([offer.price])+' each at '+offer.store+'. '+
        (item==='roller'?'This price is for the size and color shown.':
          item==='blinds'?'Hub sold separately.':'One motor per moving panel.')+
        ' Checked '+new Date(offer.observedAt).toLocaleDateString('en-US')+'.';
      detail.hidden=false;
    }
    for(const tag of root.querySelectorAll<HTMLElement>('[data-hub-cost]')) {
      const hub=quoteFor(el('[data-studio-item='+tag.dataset.hubCost+']'));
      tag.hidden=hub?.currency!=='USD';
      tag.textContent=hub?.currency==='USD'?'+ '+formatSum([hub.price]):'';
    }
  }
  function syncList() {
    if(namespace!==store.getNamespace()) {
      namespace=store.getNamespace();
      limits=readLimits(namespace,location.hash);
      drafts.clear();
      shopping.clear();
      clearFeedback();
      Object.assign(state,load());
      if(!hasDraft) Object.assign(state,initial());
      width.value='';
      scene.reset();
      render();
      return;
    }
    const saved=store.getItems();
    const selected=selectedRows();
    const mismatch=checkShade();
    const preferences=activeLimits();
    const checks=checkTask(state,selected.map(itemLimits),preferences);
    el('[data-studio-item="hub"]').toggleAttribute('data-wand-bridge',
      isWandBridge(state,selected.map(row=>row.dataset.productCardSlug??'')));
    const held=checks.blocked;
    const blocked=mismatch || needsFit(state) || !selected.length || held;
    previewOptions();
    if(mismatch)el('[data-unit-preview]').hidden=true;
    shopping.preview();
    const card=usesTapoCard(state);
    el('[data-storage-card]').hidden=!card;
    cardOwned.checked=state.cardOwned;
    const warning=el('[data-limit-warning]');
    el('[data-limit-remove]').hidden=!held || !state.extras.length;
    warning.hidden=!checks?.message;
    warning.textContent=checks?.message??'';
    bar.update(preferences,'',held);
    el('[data-task-recovery]').hidden=!held;
    el('[data-task-system]').textContent=preferences?'Review preferences':'Review system';
    if(held) {
      el('[data-system-check]').hidden=true;
      const link=el<HTMLAnchorElement>('[data-task-alternative]');
      const alt=({lighting:'hue',bedside:'hue',lock:'retrofit',camera:'tapo'} as Partial<Record<Mode,PlanItem>>)[state.mode];
      const candidate=alt && rows.find(row=>row.dataset.studioItem===alt && !selected.includes(row) && matches(row));
      link.hidden=!candidate;
      if(candidate) {
        link.href='/product/'+candidate.dataset.productCardSlug+'/';
        link.textContent='Review '+candidate.dataset.name+' →';
      } else link.removeAttribute('href');
    }
    const spec=el<HTMLAnchorElement>('[data-room-spec]');
    spec.hidden=held && spec.origin!==location.origin;
    if(held){
      el('[data-room-direct]').hidden=true;
      el('[data-camera-store]').hidden=true;
    }
    // Wait until the room panel and the studio agree on the product.
    const mode=state.mode;
    queueMicrotask(()=>{
      if(mode!==state.mode)return;
      const panel=hero.querySelector<HTMLElement>('[data-room-panel="'+mode+'"]');
      const button=panel?.querySelector<HTMLButtonElement>('.room-save');
      if(panel && button)button.hidden=button.disabled=held || panel.hasAttribute('data-plan-only');
      updateSelectionStore(hero,root,mode,blocked || !!state.ceiling || !ceiling.validity.valid);
    });
    el('.studio-checkout').hidden=blocked;
    review.hidden=blocked;
    alternative=undefined;
    const plans=savedPlans(namespace);
    const list=el<HTMLAnchorElement>('[data-studio-list]');
    list.querySelector('span')!.textContent=String(saved.length+plans.length);
    list.href=plans.length?'/cart/#my-home':'/cart/';
    if(blocked) return;
    const previous=plans.find(r=>sameTask(r,state));
    const companions=plans.filter(r=>r.room===state.room && !sameTask(r,state));
    const task=taskNames[state.mode];
    const roomName=roomNames[state.room];
    const same=previous && JSON.stringify(previous)===JSON.stringify(state);
    keepLabel.textContent=same?'Saved · '+task:(previous?'Update ':companions.length?'Add ':'Save ')+task.toLowerCase()+(companions.length && !previous?' to '+roomName:' plan');
    el('[data-saved-plan]').hidden=!plans.length;
    el('[data-save-details]').textContent=previous && !same
      ? 'Updates only '+task.toLowerCase()+' in '+roomName+'. You can undo it.'
      : companions.length?'Your other '+roomName.toLowerCase()+' plans stay separate. Each task has its own limit.'
      : card && !state.cardOwned?'Saves the camera and a microSD reminder. The card is priced separately.'
      : 'Saved in this browser with its own budget and quantities.';
    const eligible=selected.filter(r=>r.dataset.asin);
    const pending=eligible.filter(r=>!saved.some((p:{slug:string})=>p.slug===r.dataset.productCardSlug));
    save.hidden=pending.length===0;
    save.querySelector('span')!.textContent='Save '+pending.length+' Amazon model'+(pending.length===1?'':'s');
    el('.studio-order .studio-review').hidden=!save.hidden || !eligible.length;
    el('.studio-order').hidden=!eligible.length;
    el('[data-model-note]').textContent=card?'Optional Amazon list · Camera only. No microSD card added.':
      'Optional Amazon list · One of each model.'+(selected.length!==eligible.length?' SwitchBot-only items remain in the room plan.':'');
    const prices:Partial<Record<PlanItem,number>>={};
    const quotes=selected.flatMap(row=>{
      const slot=row.querySelector<HTMLElement>('[data-local-offer]')!;
      const offer=quoteFor(row);
      const specs=row.querySelector<HTMLAnchorElement>('.studio-model[target="_blank"]');
      if(specs) {
        if(!specs.dataset.specUrl) specs.dataset.specUrl=specs.href;
        const linked=!!offer || !!storeLinkFor(row.dataset.productCardSlug!) || !!row.querySelector('[data-private-store-check] a');
        if(linked) specs.removeAttribute('href');
        else specs.href=specs.dataset.specUrl;
        specs.querySelector('small')!.hidden=linked;
      }
      const item=row.dataset.studioItem as PlanItem;
      const count=units(item,state);
      const price=offer?.currency==='USD'?offer.price:undefined;
      prices[item]=price;
      const fallback=row.querySelector<HTMLElement>('[data-backup-store]');
      if(fallback) fallback.hidden=!!offer||!!storeLinkFor(row.dataset.productCardSlug!);
      const subtotal=row.querySelector<HTMLElement>('[data-line-subtotal]')!;
      subtotal.hidden=count<2;
      subtotal.textContent=(price?formatSum(Array<number>(count).fill(price))+' for '+count+' · ':'')+'Select quantity '+count+' at the store.';
      const shop=slot.querySelector('a[data-fh-track="retailer_click"]');
      if(shop && offer) shop.textContent=(count>1?'Choose '+count:'View '+(offer.model||offer.name))+' at '+offer.store+' ↗';
      return Array<number|undefined>(count).fill(price);
    });
    const budgetQuotes=taskPrices(state,quotes);
    review.textContent=el('[data-room-direct]').hidden?
      'Review devices & stores'+(budgetQuotes.every(price=>price!==undefined)?' · '+formatSum(budgetQuotes):'')+' ↓':
      'Budget & optional extras ↓';
    el('[data-summary-title]').textContent=roomName+' · '+task+' · '+quotes.length+(quotes.length===1?' device':' devices');
    el('[data-estimate]').textContent=quotes.some(price=>price!==undefined)?budget(budgetQuotes):
      card && !state.cardOwned?'Camera only · Check card cost separately':
      selected.length===1?'Check price at the store':'Check prices before buying';
    const refs=selected.flatMap(row=>{
      const n=Number(row.querySelector<HTMLElement>('[data-private-store-check]')?.dataset.referenceUsd);
      return Array<number|undefined>(units(row.dataset.studioItem!,state)).fill(Number.isFinite(n)&&n>0?n:undefined);
    });
    const preview=el('[data-private-sum]');
    preview.hidden=!refs.some(n=>n!==undefined)||quotes.some(n=>n!==undefined);
    preview.textContent=preview.hidden?'':'Private store estimate · '+budget(taskPrices(state,refs))+' · No commission';
    const note=el('[data-plan-note]');
    const invalid=!ceiling.validity.valid;
    shopping.extras();
    ceiling.setAttribute('aria-invalid',String(invalid));
    el<HTMLButtonElement>('[data-keep]').disabled=invalid;
    if(invalid) {
      trim.hidden=true;
      note.hidden=false;
      note.dataset.budget='over';
      note.textContent='Enter a whole dollar amount from $1 to $9,999 or leave the budget blank.';
      return;
    }
    const constraint=checkBudget(budgetQuotes,state.ceiling);
    note.dataset.budget=constraint.status;
    if(constraint.status==='over' && state.control==='remote' && state.fit==='wand') {
      const mini=quoteFor(el('[data-studio-item=mini]'));
      if(mini?.currency==='USD') prices.mini=mini.price;
    }
    alternative=constraint.status==='over'?budgetOption(state,prices):undefined;
    trim.hidden=!alternative;
    trim.textContent=alternative?.label??'';
    note.textContent=[constraint.message,constraint.status==='over' && state.extras.length?'Remove optional additions below to reduce the total.':
      constraint.status==='over' && !alternative?
      'We couldn’t verify a lower-cost option within your limit.':''].filter(Boolean).join(' ');
    note.hidden=!note.textContent;
    if(!saved.length) message.hidden=true;
  }
  save.addEventListener('click',()=>{
    if(el('.studio-checkout').hidden || needsFit(state) || checkTask(state,selectedRows().map(itemLimits),activeLimits()).blocked)return;
    for(const row of selectedRows()) {
      const {asin,productCardSlug:slug,name,thumb:image,category}=row.dataset;
      if(!slug || !asin || store.hasItem(asin)) continue;
      const previous=store.getItems().length;
      if (store.add({asin,slug,name,image,url:'/product/'+slug+'/'}).length>previous)
        document.dispatchEvent(new CustomEvent('flowhome:list-added',{detail:{
          product_slug:slug,category,cta_position:'home_room',
        }}));
    }
    syncList();
    if(save.hidden) step('setup_models_saved');
    message.textContent=save.hidden?'Amazon models saved separately.':'Check your saved list before continuing.';
    message.hidden=false;
    if(save.hidden) el('.studio-order .studio-review').focus({preventScroll:true});
    persist();
  });
  const controls = ['mode-choice','control','lamp','tone','storage'] as const;
  function render() {
    if(limits){
      const system=limits.system==='smartthings'?'any':limits.system;
      if(state.system!==system)Object.assign(state,readSetup({...state,system,checked:false,extras:[]}));
    }
    const {items,title,advice}=planFor(state);
    root.dataset.mode=state.mode;
    root.dataset.lampMode=state.lamp;
    const windowMode=state.mode==='blinds'||state.mode==='movie';
    const unknown=windowMode && state.fit==='unknown';
    el('.window-picker').hidden=!unknown;
    el('.studio-context').hidden=unknown;
    el('[data-fit-field]').hidden=unknown;
    el('[data-wand-guide]').hidden=state.fit!=='wand';
    const tilt=['unknown','wand'].includes(state.fit);
    root.dataset.planFragment=publicPlanFragment(state);
    root.dataset.mechanism=state.fit;
    root.toggleAttribute('data-has-fit',windowMode && tilt);
    el('[data-window-settings]').hidden=!windowMode;
    el('[data-controls]').hidden=state.fit!=='wand';
    el('[data-control=near]').hidden=state.system!=='any';
    el('[data-control=mini]').hidden=state.system==='apple';
    el('[data-quantity]').hidden=!needsMeasure(state);
    el('[data-quantity] span').textContent=state.fit==='curtain'?'Moving panels':state.fit==='roller'?'Shades':'Blinds';
    for (const k of ['windows','room','system','ceiling'] as const)
      el<HTMLInputElement>('[data-'+k+']').value=String(state[k]||'');
    if(limits?.system==='smartthings')el<HTMLSelectElement>('[data-system]').value='smartthings';
    const system=el('[data-system-check]');
    system.hidden=state.system==='any';
    system.textContent=state.system==='apple' && windowMode && tilt
      ? 'Apple Home with Hub 2 can fully close the slats downward only. You need an Apple Home Matter controller. A standard Hub Mini won’t work.'
      : windowMode && state.fit==='wand'
      ? systemNames[state.system]+' voice control needs a compatible SwitchBot hub in range. Check the hub connection in the SwitchBot app.'
      : windowMode && needsMeasure(state)
      ? 'No hub is included in this plan. Verify '+systemNames[state.system]+' support and any required hub separately.'
      : 'Check that your system supports the action you want on this model.';
    if(unknown || state.mode==='voice' || state.mode==='camera') system.hidden=true;
    el('[data-measure]').hidden=!needsMeasure(state);
    measured.checked=state.measured;
    const prompt=el('[data-fit-prompt]');
    prompt.hidden=!windowMode || unknown || !needsFit(state) || needsBridge(state);
    prompt.textContent='Confirm the measurements above to see the full plan and stores.';
    if(needsMeasure(state)) el('[data-measure] span').textContent=measureText[state.fit as keyof typeof measureText];
    fit.value=state.fit;
    el('.studio-alt').hidden=!windowMode || state.fit!=='other';
    el('[data-lamp-settings]').hidden=state.mode!=='lighting' && state.mode!=='bedside';
    el('[data-lamp-kind]').hidden=state.mode!=='lighting';
    el('[data-colors]').hidden=state.lamp!=='color' && state.mode!=='bedside';
    el('[data-storage-settings]').hidden=state.mode!=='camera';
    el('[data-studio-title]').textContent=unknown?'What covers your window?':title;
    el('[data-advice]').hidden=unknown;
    el('[data-advice]').textContent=advice;
    shopping.refresh();
    for(const attr of controls) {
      const key=attr==='mode-choice'?'mode':attr;
      for(const b of root.querySelectorAll('[data-'+attr+']'))
        b.setAttribute('aria-pressed',String(state[key]===b.getAttribute('data-'+attr)));
    }
    for (const row of rows) {
      const id=row.dataset.studioItem as PlanItem;
      row.hidden=!items.includes(id);
      row.toggleAttribute('data-optional',state.extras.includes(id));
      const qty=units(id,state);
      row.querySelector<HTMLElement>('[data-units]')!.textContent='× '+qty;
    }
    const grid=el('.studio-products');
    items.forEach((id,index)=>{
      const row=rows.find(r=>r.dataset.studioItem===id);
      if(row && grid.children[index]!==row)grid.insertBefore(row,grid.children[index]??null);
    });
    message.hidden=true;
    scene.refresh();
    syncList();
    reflectLighting();
    reflectSelection(state);
    if(hero.dataset.task!==state.mode && state.mode!=='movie')
      document.dispatchEvent(new CustomEvent('flowhome:studio-scene',{detail:state.mode}));
  }
  function choose(key:string,value:string|number|boolean|PlanItem[],fromPhoto=false) {
    start();
    const preferences=activeLimits();
    if(preferences && key==='system'){
      bar.commit(limitsFromQuiz(String(value),preferences.cap,preferences.effort));
      return;
    }
    const previous={mode:state.mode,pick:state.pick,extras:state.extras,fit:state.fit};
    clearFeedback();
    if(key==='mode'){
      const next=value as Mode;
      const fresh=!fromPhoto && state.mode!==next && !drafts.has(next);
      Object.assign(state,switchTask(state,next,drafts));
      if(fresh)state.pick=shopping.suggest(state);
    }
    if(['fit','pick','system','room','lamp','storage'].includes(key) && value!==state[key as keyof Setup]){
      state.checked=false;
      state.extras=[];
    }
    if(key==='lamp' && state.lamp!==value)state.pick=null;
    if(key==='room' && value!==state.room){
      state.cardOwned=false;
      state.ceiling=0;
    }
    if(['fit','windows','room'].includes(key)) state.measured=false;
    Object.assign(state,readSetup({...state,[key]:value}));
    if(key==='mode' && previous.mode!==state.mode) step('setup_task_select');
    if(key==='fit' && state.fit==='other' && previous.fit!==state.fit) step('setup_no_fit');
    if(key==='pick' && state.pick && previous.pick!==state.pick) step('setup_model_select',state.pick);
    if(key==='extras'){
      for(const id of state.extras)if(!previous.extras.includes(id)) step('setup_addon_add',id);
      for(const id of previous.extras)if(!state.extras.includes(id)) step('setup_addon_remove',id);
    }
    if ((location.hash.startsWith('#studio-') || location.hash.startsWith('#room-plan-')) && location.hash!=='#studio-'+state.mode)
      history.replaceState(history.state,'','#studio-'+state.mode);
    if(limits && location.hash==='#studio-'+state.mode)saveLimits(namespace,limits,location.hash);
    render();
    persist();
  }
  for(const attr of controls) {
    for(const b of root.querySelectorAll<HTMLButtonElement>('[data-'+attr+']'))
      bindRoomChoice(b,()=>choose(attr==='mode-choice'?'mode':attr,b.getAttribute('data-'+attr)!));
  }
  fit.addEventListener('change',()=>choose('fit',fit.value));
  el('[data-limit-remove]').addEventListener('click',()=>{
    choose('extras',[]);
    el('[data-studio-title]').focus();
  });
  const roomCheck=el<HTMLInputElement>('[data-room-check]');
  const inlineFit=hero.querySelector<HTMLElement>('[data-selection-fit]')!;
  const inlineCheck=inlineFit.querySelector<HTMLInputElement>('[data-selection-check]')!;
  function confirmFit(checked:boolean){
    choose('checked',checked);
    if(state.checked)step('setup_fit_confirmed',planFor(state).items[0]);
  }
  roomCheck.addEventListener('change',()=>confirmFit(roomCheck.checked));
  inlineCheck.addEventListener('change',()=>{
    if(inlineFit.dataset.mode===state.mode && !el('.room-check').hidden)confirmFit(inlineCheck.checked);
  });
  function openFit(mode?:string){
    const panel=hero.querySelector<HTMLElement>('[data-room-panel][aria-hidden="false"]');
    const slug=panel?.dataset.activeSlug;
    if(!slug || mode!==state.mode || mode!==panel?.dataset.roomPanel || state.checked ||
      state.ceiling || !ceiling.validity.valid || state.extras.length || el('.room-check').hidden ||
      panel.hasAttribute('data-plan-only') || !inlineFit.hidden)return false;
    start();
    inlineFit.dataset.mode=mode;
    inlineFit.dataset.slug=slug;
    inlineFit.querySelector('span')!.textContent=el('.room-check span').textContent;
    inlineFit.querySelector<HTMLAnchorElement>('a')!.href='/product/'+slug+'/#installation-checks';
    inlineCheck.checked=false;
    inlineFit.hidden=false;
    panel.closest('.v4-decision-dock')!.scrollIntoView({block:'nearest',behavior:'instant'});
    inlineCheck.focus({preventScroll:true});
    return true;
  }
  for(const b of root.querySelectorAll<HTMLElement>('[data-covering]')) {
    b.addEventListener('click',()=>{
      choose('fit',b.dataset.covering!);
      el('[data-studio-title]').focus({preventScroll:true});
    });
  }
  measured.addEventListener('change',()=>{
    choose('measured',measured.checked);
    if(state.measured) step('setup_fit_confirmed',planFor(state).items[0]);
  });
  trim.addEventListener('click',()=>{
    const requested=alternative;
    syncList();
    if(!requested || requested.label!==alternative?.label) return;
    clearFeedback();
    restore={windows:state.windows,control:state.control};
    state.windows=requested.windows;
    state.control=requested.control;
    render();
    persist();
    untrim.hidden=false;
    untrim.focus({preventScroll:true});
  });
  untrim.addEventListener('click',()=>{
    if(!restore) return;
    Object.assign(state,restore);
    clearFeedback();
    render();
    persist();
    (trim.hidden?ceiling:trim).focus({preventScroll:true});
  });
  // Update the price note while the user types. A change listener on blur
  // would move the save button between pointerdown and click on mobile.
  ceiling.addEventListener('input',()=>{
    start();
    clearFeedback();
    if(ceiling.validity.valid) {
      state.ceiling=Number(ceiling.value);
      persist();
    }
    syncList();
  });
  for(const k of ['room','windows','system']) {
    const field=el<HTMLInputElement>('[data-'+k+']');
    field.addEventListener('change',()=>choose(k,k==='windows'?Number(field.value):field.value));
  }
  for(const btn of root.querySelectorAll<HTMLElement>('[data-replace]'))
    btn.addEventListener('click',()=>choose('fit',btn.dataset.replace!));
  el('[data-keep]').addEventListener('click',()=>{
    if(el('.studio-checkout').hidden || needsFit(state) || !selectedRows().length || !ceiling.validity.valid ||
      checkTask(state,selectedRows().map(itemLimits),activeLimits()).blocked)return;
    const before=savedPlans(namespace).find(plan=>sameTask(plan,state));
    if(before && JSON.stringify(before)===JSON.stringify(state)){
      el('[data-kept]').textContent='This plan is already saved.';
      return;
    }
    const ok=storeRoom(namespace,state);
    el('[data-kept]').textContent=ok?taskNames[state.mode]+' saved in '+roomNames[state.room]+'.':'Browser storage unavailable.';
    if(ok) {
      undo={before,after:readSetup(state)};
      undoButton.textContent=before?'Undo update':'Undo save';
      undoButton.hidden=false;
      syncList();
      document.dispatchEvent(new Event('flowhome:plans-updated'));
      step('setup_complete');
    }
  });
  undoButton.addEventListener('click',()=>{
    if(!undo) return;
    const {before}=undo;
    const ok=undoRoomChange(namespace,undo);
    clearFeedback();
    if(ok) {
      if(before)Object.assign(state,before);
      render();
      persist();
      document.dispatchEvent(new Event('flowhome:plans-updated'));
    }
    el('[data-kept]').textContent=ok?(before?'Previous plan restored.':'Save undone. Your preview is still here.'):'The saved plan changed. Check your saved rooms.';
    el('[data-keep]').focus();
  });
  el('[data-reset]').addEventListener('click',()=>{
    if(activeLimits() && saveLimits(namespace))document.dispatchEvent(new Event('flowhome:limits'));
    limits=undefined;
    drafts.clear();
    shopping.clear();
    Object.assign(state,initial());
    width.value='';
    hasDraft=false;
    clearFeedback();
    if(location.hash.startsWith('#studio-') || location.hash.startsWith('#room-plan-')) history.replaceState(history.state,'','#studio');
    scene.reset();
    render();
    try { localStorage.removeItem(key()); } catch { /* storage unavailable */ }
    el('[data-mode-choice=cleaning]').focus();
  });
  function show(mode?:string) {
    const fold=root.closest<HTMLDetailsElement>('[data-studio-fold]');
    if(fold)fold.open=true;
    if(mode && modes.includes(mode as Mode)) choose('mode',mode,true);
    el('h2').focus({preventScroll:true});
    root.scrollIntoView({block:'start',behavior:'instant'});
  }
  function openFrom(button: HTMLElement) {
    if(button.closest('.selection-action') && openFit(button.dataset.openStudio)){
      button.querySelector('[data-launch-label]')!.textContent='Full setup';
      return;
    }
    show(button.dataset.openStudio);
    if(button.closest('.selection-action') && state.mode==='blinds'){
      const options=el<HTMLElement>('[data-studio-title]');
      options.scrollIntoView({block:'center',behavior:'instant'});
      options.focus({preventScroll:true});
    }
  }
  function setLamp(value: string) {
    Object.assign(state,switchTask(state,'lighting',drafts));
    choose('lamp',value);
  }
  document.addEventListener('flowhome:offers',syncList);
  document.addEventListener('flowhome:limits',()=>{
    if(!limits)return;
    const next=readLimits(namespace);
    if(JSON.stringify(next)===JSON.stringify(limits))return;
    limits=next;
    if(!next)state.system='any';
    clearFeedback();
    render();
  });
  document.addEventListener('flowhome:scene-change',e=>{
    const mode=(e as CustomEvent).detail as Mode;
    if(!modes.includes(mode)||mode===state.mode)return;
    clearFeedback();
    Object.assign(state,switchTask(state,mode,drafts));
    render();
  });
  document.addEventListener('flowhome:retail-rendered',syncList);
  window.addEventListener('pageshow',event=>{
    // Back from a model or the list can restore a cached document. Apply
    // edits made there without overwriting an unrelated room or shared plan.
    if(event.persisted && limits){
      const next=readLimits(namespace,location.hash);
      if(JSON.stringify(next)!==JSON.stringify(limits)){
        limits=next;
        if(!limits)state.system='any';
        clearFeedback();
        render();
        return;
      }
    }
    syncList();
  });
  store.subscribe(syncList);
  window.addEventListener('storage',syncList);
  // Preserve a selection made while the optional studio module was loading.
  const recent=location.hash?undefined:readCatalog();
  const suggested=recent && suggestedRoom(recent);
  const pending=hero.dataset.pendingSelection ?? location.hash.match(/^#explore-([a-z]+)$/)?.[1] ?? suggested;
  if(pending && modes.includes(pending as Mode) && pending!==state.mode)
    Object.assign(state,switchTask(state,pending as Mode,drafts));
  if(recent && pending===suggested && pending===state.mode && !hasDraft && recent.count){
    const single=recent.models.length===1?recent.models[0]:undefined;
    const pick=single ? rows.find(row=>row.dataset.productCardSlug===single)?.dataset.studioItem :
      state.mode==='camera' && recent.power==='battery' ? 'camera' : undefined;
    const system=recent.filters.system;
    Object.assign(state,readSetup({...state,...(pick?{pick}:{}),...(!limits && system && system!=='smartthings'?{system}:{})}));
  }
  delete hero.dataset.pendingSelection;
  render();
  root.removeAttribute('inert');
  function fromHash() {
    if(location.hash==='#studio-shopping' || location.hash==='#studio-budget'){
      const fold=root.closest<HTMLDetailsElement>('[data-studio-fold]');
      if(fold)fold.open=true;
      const target=root.querySelector<HTMLElement>(location.hash);
      if(target && target.getClientRects().length)target.scrollIntoView({block:'start',behavior:'instant'});
      else show();
      return;
    }
    const preview=previewModel(location.hash);
    if(preview) {
      // Keep a returning shopper's task, budget and measurements intact. New
      // visitors can start with the window picker after closing the preview.
      if(!hasDraft && !viewer.open) {
        Object.assign(state,switchTask(state,'blinds',drafts));
        render();
      }
      show();
      inspect(preview);
      return;
    }
    if(viewer.open)viewer.close();
    if(location.hash.startsWith('#studio-')||location.hash.startsWith('#room-plan-'))width.value='';
    const preset=roomPreset(location.hash);
    if(preset){
      clearFeedback();
      if(state.mode!==preset.mode)drafts.set(state.mode,readSetup(state));
      Object.assign(state,readSetup({...preset,room:sceneRoom[preset.mode]}));
      render();
      show();
      return;
    }
    const shared=readWindowLink(location.hash,hasDraft?state:undefined) ?? readPlanFragment(location.hash);
    if(shared) {
      clearFeedback();
      if(location.hash.startsWith('#studio-plan-'))limits=undefined;
      Object.assign(state,shared);
      render();
      show();
    } else if(location.hash.startsWith('#studio-plan-')) {
      show();
      el('[data-fit-prompt]').hidden=false;
      el('[data-fit-prompt]').textContent='That shared plan could not be opened. Choose your setup here.';
    } else if(location.hash.startsWith('#room-plan-')) {
      clearFeedback();
      limits=undefined;
      const plan=planFromHash(savedPlans(namespace),location.hash);
      if(plan){Object.assign(state,plan);render();persist();}
      show();
      if(!plan) {
        el('[data-fit-prompt]').hidden=false;
        el('[data-fit-prompt]').textContent='Open your saved list to choose the exact room and task.';
      }
    } else if(location.hash==='#studio') show();
    else if(location.hash.startsWith('#studio-')) {
      const mode=location.hash.slice(8);
      if(modes.includes(mode as Mode)) {
        // Landing on a campaign URL is a view, not an intentional configuration.
        if(limits){
          // Start the requested demo without carrying a previous room's
          // measurements, installation confirmations or room total into it.
          Object.assign(state,readSetup({mode,room:sceneRoom[mode as Mode]}));
        } else {
          if(!hasDraft)state.room=sceneRoom[mode as Mode];
          Object.assign(state,switchTask(state,mode as Mode,drafts));
        }
        render();
        show();
      }
    }
  }
  window.addEventListener('hashchange',fromHash);
  fromHash();
  return { openFrom, setLamp };
}

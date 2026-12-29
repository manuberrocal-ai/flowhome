import {choicesFor,checkFor,extrasFor,mainChoice,prioritize,startingPick} from './room-choices.ts';
import {budget,checkBudget,formatSum,planFor,sceneRoom,usesWindow,type Mode,type PlanItem,type Setup} from './setup-plan.ts';
import {units} from './home-plans.ts';
import {cameraFits,cameraKit} from './camera-kit.ts';
import {storeLinkFor,type Offer} from './local-offers.ts';
import {quickRoom} from './room-purchase.ts';
import {isSearchOnly} from './amazon-options.ts';

const make=<T extends keyof HTMLElementTagNameMap>(tag:T,text='')=>{
  const node=document.createElement(tag);
  node.textContent=text;
  return node;
};
const defaultMode={living:'cleaning',bedroom:'blinds',entry:'lock'} as const;

export function roomShopping(root:HTMLElement,state:Setup,rows:HTMLElement[],
  quote:(row:HTMLElement)=>Offer|undefined,
  choose:(key:string,value:string|boolean|PlanItem[])=>void) {
  function get<T extends HTMLElement=HTMLElement>(selector:string) {return root.querySelector<T>(selector)!;}
  const byId=new Map(rows.map(r=>[r.dataset.studioItem as PlanItem,r]));
  const row=(key:PlanItem)=>byId.get(key)!;
  const price=(key:PlanItem)=>quote(row(key));
  const name=(key:PlanItem)=>row(key).dataset.name!;
  const soldOut=(key:PlanItem)=>!!row(key).querySelector('[data-verified-stock] .sb-out,[data-private-store-check] .sb-out');
  const areas=Array.from(root.querySelectorAll<HTMLButtonElement>('[data-area]'));
  const modes=Array.from(root.querySelectorAll<HTMLButtonElement>('[data-in-room]'));
  const picker=get('.room-picks');
  const status=get('.room-change');
  const cards=get('.room-additions');
  const air=get<HTMLButtonElement>('[data-air-interest]');
  const hub=get<HTMLButtonElement>('[data-hub-toggle]');
  let airRequested=false;
  air.addEventListener('click',()=>{airRequested=!airRequested;extras();});
  hub.addEventListener('click',()=>{
    const remove=state.extras.includes('mini');
    if(!remove&&!canAdd('mini').ok)return;
    choose('extras',remove?state.extras.filter(id=>id!=='mini'):[...state.extras,'mini']);
  });
  const check=get<HTMLInputElement>('[data-room-check]');
  const remembered:Record<string,Mode>={...defaultMode};
  for(const button of areas)button.addEventListener('click',()=>{
    const area=button.dataset.area!;
    if(area!==sceneRoom[state.mode])choose('mode',remembered[area]);
  });
  get('[data-skip-extras]').addEventListener('click',ev=>{
    ev.preventDefault();
    get('#room-store-options').focus({preventScroll:true});
    get('#room-store-options').scrollIntoView({block:'start',behavior:'instant'});
  });
  function refresh(){
    const area=sceneRoom[state.mode];
    remembered[area]=state.mode;
    for(const button of areas)button.setAttribute('aria-pressed',String(button.dataset.area===area));
    for(const button of modes)button.hidden=button.dataset.inRoom!==area;
    get('.studio-tabs').dataset.areaSize=String(modes.filter(b=>!b.hidden).length);
    const required=checkFor(state);
    get('.room-check').hidden=!required;
    get('.room-check span').textContent=required;
    check.checked=state.checked;
    status.textContent='';
  }
  function directPurchase(item:PlanItem|undefined){
    const box=get('[data-room-direct]');
    const target=get('[data-direct-link]');
    const model=item&&byId.get(item);
    const source=model?.querySelector<HTMLAnchorElement>('[data-backup-store] [data-fh-amazon-cta]');
    const slug=model?.dataset.productCardSlug;
    const asin=model?.dataset.asin;
    const eligible=item && model && slug && source && source.dataset.productSlug===slug &&
      source.dataset.asin===asin && quickRoom(state,{
        asin,slug,href:source.href,systems:model.dataset.allowedSystems,
        validBudget:get<HTMLInputElement>('[data-ceiling]').validity.valid,
        unavailable:soldOut(item),alternative:!!price(item)||!!storeLinkFor(slug),
      })===item;
    box.hidden=!eligible;
    if(!eligible){
      target.replaceChildren();
      return;
    }
    // Reuse the exact link checked at build time. Preserve keyboard focus
    // when an unrelated saved-list or offer update fires.
    if(target.firstElementChild?.getAttribute('href')!==source.href){
      const link=source.cloneNode(true) as HTMLAnchorElement;
      link.dataset.ctaPosition='home_room_quick';
      link.setAttribute('aria-label',(isSearchOnly({asin,slug})?'Search Amazon for ':'Check price on Amazon for ')+name(item));
      target.replaceChildren(link);
    }
    get('[data-direct-limit]').textContent=state.ceiling?'Check the price against your $'+state.ceiling+' limit. ':'';
  }
  function preview(){
    const current=mainChoice(state);
    const showHub=state.mode==='lock'&&current==='botLock'&&state.system!=='apple';
    get('[data-lock-access]').hidden=!showHub;
    if(showHub){
      const lock=price('botLock'), mini=price('mini');
      const selected=state.extras.includes('mini');
      const allowed=canAdd('mini');
      const pair=lock?.currency==='USD'&&mini?.currency==='USD'?
        'Lock Pro + Hub Mini · '+formatSum([lock.price,mini.price])+' before tax. ':'Check both prices at the store. ';
      get('[data-access-cost]').textContent=pair+'Skip the hub if you already have a compatible one in range.';
      hub.disabled=!selected&&!allowed.ok;
      hub.setAttribute('aria-pressed',String(selected));
      hub.textContent=(selected?'Remove Hub Mini':allowed.ok?'Add Hub Mini':allowed.label)+
        (mini?.currency==='USD'?' · '+formatSum([mini.price]):'');
    }
    const options=prioritize(choicesFor(state),price);
    const kit=state.mode==='camera'?cameraKit(state):null;
    const summary=get('[data-camera-kit]');
    const storePanel=get('[data-camera-store]');
    summary.hidden=storePanel.hidden=!kit?.fits;
    const cameraQuote=kit?.fits?price(kit.id):undefined;
    const quick=!!kit?.fits && !state.extras.length && get<HTMLInputElement>('[data-ceiling]').validity.valid &&
      (!state.ceiling || !cameraQuote || cameraQuote.price<=state.ceiling);
    storePanel.toggleAttribute('data-quick',quick);
    if(kit?.fits){
      summary.textContent=kit.equipment;
      get('[data-camera-limit]').textContent=state.ceiling?'Check the full kit against your $'+state.ceiling+' limit. ':'Check what’s included. ';
      const guide=get<HTMLAnchorElement>('[data-camera-guide]');
      guide.href=kit.source;
      guide.textContent=kit.model.model+' requirements ↗';
    }
    for(const button of storePanel.querySelectorAll<HTMLElement>('[data-camera-buy]'))
      button.hidden=!quick || button.dataset.cameraBuy!==kit?.id;
    picker.setAttribute('aria-label',kit?'Choose camera power':state.mode==='cleaning'?'Choose a cleaning priority':'Choose a device');
    picker.hidden=options.length<2;
    const signature=options.map(c=>c.id).join(',');
    if(picker.dataset.order!==signature){
      const focused=picker.querySelector<HTMLElement>(':focus')?.dataset.pick;
      picker.dataset.order=signature;
      picker.replaceChildren(...options.map(c=>{
        const b=make('button');
        b.type='button';
        b.dataset.pick=c.id;
        if(state.mode==='cleaning'||state.mode==='camera'){
          const template=get<HTMLTemplateElement>('[data-cleaning-icons]');
          const icon=template.content.querySelector('[data-illustration="'+c.id+'"] svg');
          if(icon)b.append(icon.cloneNode(true));
        }
        b.append(make('strong',c.label),make('small',c.hint),make('span'));
        b.addEventListener('click',()=>{if(mainChoice(state)!==c.id)choose('pick',c.id);});
        return b;
      }));
      if(focused)picker.querySelector<HTMLElement>('[data-pick="'+focused+'"]')?.focus({preventScroll:true});
    }
    for(const b of picker.querySelectorAll<HTMLButtonElement>('[data-pick]')) {
      const id=b.dataset.pick as PlanItem;
      const offer=price(id);
      b.setAttribute('aria-pressed',String(id===current));
      b.querySelector('span')!.textContent=kit && !cameraFits({pick:id,system:state.system})?'System unverified':
        offer?formatSum([offer.price]):soldOut(id)?'Check stock':'Price at store';
    }
    const item=planFor(state).items[0];
    directPurchase(item);
    get('.room-current').hidden=usesWindow(state)||!item||!!kit;
    if(usesWindow(state)||!item||kit)return;
    const model=row(item);
    const detail=get<HTMLAnchorElement>('[data-room-spec]');
    const offer=price(item);
    const profile=model.querySelector<HTMLAnchorElement>('.studio-model')!;
    const art=get('[data-room-art]');
    if(art.dataset.model!==item){
      const picture=profile.querySelector('img,svg')?.cloneNode(true) as HTMLElement|undefined;
      art.dataset.model=item;
      art.replaceChildren(...(picture?[picture]:[]));
      art.hidden=!picture;
    }
    get('[data-room-current]').textContent=name(item)+(offer?' · '+formatSum([offer.price]):'');
    const merchant=offer??storeLinkFor(model.dataset.productCardSlug!);
    const store=offer?.store??'SwitchBot';
    detail.href=model.dataset.asin?profile.href:merchant?.url||profile.dataset.specUrl||profile.href;
    const seller=!model.dataset.asin && !!merchant;
    detail.rel=seller?'nofollow sponsored noopener noreferrer':'noopener noreferrer nofollow';
    detail.textContent=seller?(offer?'View at ':'Check price at ')+store+' ↗':'Check fit ↗';
    if(seller) {
      detail.dataset.fhTrack='retailer_click';
      detail.dataset.shop=store==='SwitchBot'?'switchbot':'retailer';
      detail.dataset.productSlug=merchant.slug;
    } else {
      delete detail.dataset.fhTrack;
      delete detail.dataset.shop;
      delete detail.dataset.productSlug;
    }
    const disclosure=get('[data-room-disclosure]');
    const ranked=!picker.hidden && options.some(o=>price(o.id)?.salePriority);
    disclosure.hidden=!ranked && !(seller&&(!offer||offer.affiliate===true));
    disclosure.textContent=ranked?'We may earn a commission on purchases. This can affect which model appears first.':
      'FlowHome may earn a commission from this link.';
  }
  function addition(id:PlanItem,why:string,kind:string){
    const tile=make('article');
    tile.dataset.extra=id;
    const picture=row(id).querySelector('img,svg')?.cloneNode(true) as HTMLElement|undefined;
    if(picture){picture.setAttribute('aria-hidden','true');tile.append(picture);}
    const info=make('div');
    info.append(make('small',kind),make('h4',name(id)),make('p',why));
    const button=make('button');
    button.type='button';
    button.dataset.include=id;
    button.addEventListener('click',()=>{
      const remove=state.extras.includes(id);
      if(!remove && !canAdd(id).ok)return;
      const wanted=remove?state.extras.filter(v=>v!==id):[...state.extras,id];
      choose('extras',wanted);
      status.textContent=(remove?'Removed ':'Added ')+name(id)+'. '+get('[data-estimate]').textContent;
      if(!button.isConnected)get('#room-store-options').focus({preventScroll:true});
    });
    const shop=make('a');
    shop.target='_blank';
    shop.rel='nofollow sponsored noopener noreferrer';
    shop.className='extra-store';
    shop.hidden=true;
    tile.append(info,shop,button);
    return tile;
  }
  function canAdd(id:PlanItem){
    if(!extrasFor(state).some(e=>e.id===id))return {ok:false,label:'Unavailable'};
    if(state.mode==='voice'&&state.extras.length)return {ok:false,label:'Pick one light option'};
    if(!price(id)&&(!(row(id).dataset.asin||storeLinkFor(row(id).dataset.productCardSlug!))||soldOut(id)))return {ok:false,label:'Check stock'};
    if(!get<HTMLInputElement>('[data-ceiling]').validity.valid)return {ok:false,label:'Check budget'};
    if(state.ceiling){
      const all=[...planFor(state).items,id].flatMap(key=>Array(units(key,state)).fill(price(key)?.price));
      const result=checkBudget(all,state.ceiling);
      if(result.status!=='within')return {ok:false,label:result.status==='partial'?'Missing price':'Over budget'};
    }
    return {ok:true,label:'Add'};
  }
  function extras(){
    const choices=extrasFor(state).filter(({id})=>state.extras.includes(id)||
      (!!price(id)||!!(row(id).dataset.asin||storeLinkFor(row(id).dataset.productCardSlug!))&&!soldOut(id)));
    const list=prioritize(choices,price);
    // An unaffordable suggestion must not displace a usable one.
    list.sort((a,b)=>Number(canAdd(b.id).ok||state.extras.includes(b.id))-Number(canAdd(a.id).ok||state.extras.includes(a.id)));
    get('.room-extras').hidden=!list.length;
    air.hidden=state.mode!=='cleaning';
    if(state.mode==='cleaning'&&state.extras.includes('botAir'))airRequested=true;
    cards.hidden=!air.hidden&&!airRequested;
    air.setAttribute('aria-expanded',String(!cards.hidden));
    air.textContent=cards.hidden?'Also need air filtration?':state.extras.includes('botAir')?'Air purifier added':'Hide air care';
    air.disabled=state.mode==='cleaning'&&state.extras.includes('botAir');
    get('.extras-note').hidden=cards.hidden;
    const signature=state.mode+'/'+list.map(e=>e.id).join(',');
    if(cards.dataset.order!==signature){
      const focused=cards.querySelector<HTMLElement>(':focus')?.dataset.include;
      cards.dataset.order=signature;
      cards.replaceChildren(...list.map(e=>addition(e.id,e.why,e.kind)));
      if(focused)cards.querySelector<HTMLElement>('[data-include="'+focused+'"]')?.focus({preventScroll:true});
    }
    let missing=false;
    for(const b of cards.querySelectorAll<HTMLButtonElement>('[data-include]')){
      const id=b.dataset.include as PlanItem;
      const selected=state.extras.includes(id);
      const {ok,label}=canAdd(id);
      const cost=price(id);
      const n=units(id,state);
      const amount=cost?formatSum(Array(n).fill(cost.price)):'Check price';
      b.setAttribute('aria-pressed',String(selected));
      b.disabled=!selected&&!ok;
      const unknown=!selected && label==='Missing price';
      missing||=unknown;
      const shop=b.parentElement!.querySelector<HTMLAnchorElement>('.extra-store')!;
      const slug=row(id).dataset.productCardSlug!;
      const cj=storeLinkFor(slug);
      const amazon=row(id).querySelector<HTMLAnchorElement>('[data-backup-store] [data-fh-amazon-cta]');
      const destination=cj?.url??amazon?.href;
      shop.hidden=!!cost||selected||!destination||soldOut(id);
      if(!shop.hidden&&destination){
        shop.href=destination;
        shop.textContent=!cj && isSearchOnly({slug,asin:row(id).dataset.asin})?'Search Amazon ↗':'Check price '+(cj?'at SwitchBot':'on Amazon')+' ↗';
        shop.setAttribute('aria-label',shop.textContent+' · '+name(id));
        shop.dataset.productSlug=slug;
        shop.dataset.ctaPosition='home_room';
        shop.toggleAttribute('data-fh-amazon-cta',!cj);
        if(cj){shop.dataset.fhTrack='retailer_click';shop.dataset.shop='switchbot';}
        else {delete shop.dataset.fhTrack;delete shop.dataset.shop;}
      } else shop.removeAttribute('href');
      b.hidden=unknown&&!shop.hidden;
      b.textContent=(selected?'Remove from plan':ok?'Add to plan':label)+(n>1?' × '+n:'')+(cost?' · '+amount:'');
      b.setAttribute('aria-label',b.textContent+' · '+name(id));
    }
    get('[data-room-price-note]').hidden=cards.hidden||!missing;
    if(status.textContent)status.textContent=state.extras.length?'Plan now '+budget(planFor(state).items.flatMap(id=>Array(units(id,state)).fill(price(id)?.price))):'';
  }
  return {refresh,preview,extras,suggest:(s:Setup)=>startingPick(s,price),clear(){airRequested=false;Object.assign(remembered,defaultMode);}};
}

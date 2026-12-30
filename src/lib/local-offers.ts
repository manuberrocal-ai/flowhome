export type Offer = { slug: string; name: string; brand?: string; model?: string; category?: string | null; installation?: string | null; store: string; url: string; price: number; currency: string; observedAt: string; validUntil: string; purpose: string; conditions: string; promotion?: boolean; featured: boolean; pack?: string; affiliate?: boolean; salePriority?: number };

import {isSwitchBotDestination} from './cj-switchbot-link.ts';

export type StoreLink={slug:string;url:string;sourceUrl:string;observedAt:string;validUntil:string;
  card?:{name:string;category:string;purpose:string;conditions:string}};
let links:StoreLink[]=[];
export function validStoreLink(l:StoreLink,now=Date.now()){
  const start=Date.parse(l?.observedAt),end=Date.parse(l?.validUntil);
  return start<=now&&now<end&&end-start<=86400000&&isSwitchBotDestination(l.slug,l.sourceUrl,l.url,true);
}
export function publishLinks(list:StoreLink[]){
  links=list.filter(l=>validStoreLink(l));
}
export function storeLinkFor(slug:string){
  return links.find(l=>l.slug===slug&&validStoreLink(l));
}
// A destination may outlive the price. Keep these links out of offerFor,
// shipping estimates, budget filters and stock checks.
export function checkPricePanel(link:StoreLink){
  const panel=document.createElement('div');
  panel.className='verified-offer store-check-only';
  panel.dataset.expiresAt=link.validUntil;
  const note=document.createElement('p');
  note.className='offer-date';
  const date = new Date(link.observedAt).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
  note.textContent='Link checked '+date+'. Confirm price and stock at SwitchBot US. FlowHome may earn a commission.';
  const a=document.createElement('a');
  a.textContent='Check price at SwitchBot ↗';
  if(link.card?.name)a.setAttribute('aria-label',a.textContent+' · '+link.card.name);
  a.href=link.url;
  a.target='_blank';
  a.rel='nofollow sponsored noopener noreferrer';
  a.className='editorial-button';
  Object.assign(a.dataset,{shop:'switchbot',fhTrack:'retailer_click',productSlug:link.slug,ctaPosition:'retailer_offer'});
  panel.append(note,a);
  return panel;
}
export function showPriceChecks(container:HTMLElement) {
  for(const slot of container.querySelectorAll<HTMLElement>('[data-price-check]')){
    const link=storeLinkFor(slot.dataset.priceCheck!);
    if(link)slot.append(checkPricePanel(link));
  }
}
let active: Offer[] = [];
export function publishOffers(offers: Offer[]) {
  if (JSON.stringify(active) === JSON.stringify(offers)) return;
  active = offers;
  document.dispatchEvent(new Event('flowhome:offers'));
}
export function offerFor(p: {slug:string; brand?:unknown; model?:unknown}) {
  return active.find(o=>o.slug===p.slug && o.brand && o.brand===p.brand && o.model && o.model===p.model &&
    o.currency==='USD' && Number.isFinite(o.price) && o.price>0 &&
    Date.parse(o.observedAt)<=Date.now() && Date.parse(o.validUntil)>Date.now());
}

type Unavailable={slug:string;model:string;validUntil:string;observedAt:string;available:boolean};
let unavailable:Unavailable[]=[];
// LiveCatalog calls this only with public, validated stock checks, never preview research.
export function publishUnavailable(checks:Unavailable[]){
  unavailable=checks.filter(x=>x.available===false);
}
export function comparisonCost(p:{slug:string;brand?:unknown;model?:unknown}){
  const out=unavailable.find(x=>x.slug===p.slug && x.model===p.model && p.brand==='SwitchBot' &&
    Date.parse(x.observedAt)<=Date.now() && Date.now()<Date.parse(x.validUntil));
  if(out)return 'Out of stock at SwitchBot · Checked '+new Date(out.observedAt).toLocaleDateString('en-US');
  const offer=offerFor(p);
  if(offer?.currency==='USD' && Number.isFinite(offer.price) && offer.price>0 && Date.parse(offer.observedAt)<=Date.now())
    return '$'+offer.price.toFixed(2)+' · '+offer.store+' · '+(offer.pack||'Check package')+' · Checked '+new Date(offer.observedAt).toLocaleDateString('en-US');
  if(p.brand==='SwitchBot' && storeLinkFor(p.slug))return 'Check price and stock at SwitchBot';
  return '';
}

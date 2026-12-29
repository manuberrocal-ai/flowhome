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
  note.textContent='Check availability at SwitchBot US. FlowHome may earn a commission.';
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
  return active.find(o=>o.slug===p.slug && o.brand && o.brand===p.brand && o.model && o.model===p.model && Date.parse(o.validUntil)>Date.now());
}

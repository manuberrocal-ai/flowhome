import { canTransferAmazonAsin, completeAmazonSelection, getUniqueItemCount, getCartStore } from './cart-store.js';
import { restoreDraft, reviewedDraft, saveDraft, restoreSource, copiedPlan, changedPlan } from './transfer-draft.js';
import { getProductThumbnailSet } from './product-thumbnails.js';
import { blindReminder, fitHold, wandSlug } from './fit-memory.ts';
import { savedSetup } from './saved-setup.ts';
import { checkModel, currentLimits } from './shopping-guard.ts';
import { isSearchOnly } from './amazon-options.ts';

import { getLocalProductIllustration, getIllustrationCaption, getIllustrationAlt } from './product-image-policy.js';

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
}

const SAVED_LABEL = 'Saved';
const REMOVE_LABEL = 'Remove';
const ADD_LABEL = 'Add to list';
const cartDockSetups = new WeakMap();
const cartPageSetups = new WeakMap();

export function syncProductButtons(items, root = document) {
  const savedIds = new Set(items.flatMap((item) => [item.asin, item.slug].filter(Boolean)));
  root.querySelectorAll('[data-flow-cart-add]').forEach((button) => {
    const asin = button.dataset.asin?.toUpperCase();
    const isSaved = Boolean((asin && savedIds.has(asin)) || (button.dataset.slug && savedIds.has(button.dataset.slug)));
    button.classList.toggle('is-added', isSaved);
    button.setAttribute('aria-pressed', String(isSaved));
    button.setAttribute('aria-label', isSaved
      ? `${SAVED_LABEL}: ${button.dataset.name ?? 'this product'}. Remove from your FlowHome list`
      : `${ADD_LABEL}: ${button.dataset.name ?? 'this product'}`);
    button.setAttribute('title', isSaved ? REMOVE_LABEL : ADD_LABEL);
    // Update visible label when the button exposes a text label next to the icon.
    const label = button.querySelector('.product-card-side-action-label');
    if (label) {
      label.textContent = isSaved ? SAVED_LABEL : ADD_LABEL;
      // On compact ProductCard buttons the "Saved" copy is short, so render
      // the state visually without changing layout under small viewports.
      const countBadge = button.querySelector('.flow-cart-button-count');
      if (countBadge) {
        countBadge.textContent = isSaved ? '1' : '0';
        countBadge.hidden = !isSaved;
      }
    }
  });
}

export function setupCartDock() {
  const existingSetup = cartDockSetups.get(document);
  if (existingSetup) return existingSetup.cleanup;
  const store = getCartStore();
  const dock = document.querySelector('[data-flow-cart-dock]');
  const count = document.querySelector('[data-flow-cart-count]');
  const clearButton = document.querySelector('[data-flow-cart-clear]');
  let lastVisibility = Boolean(dock && !dock.hidden);
  let lastButtonSignature = '';
  const sync = (items) => {
    const itemCount = getUniqueItemCount(items);
    const visible = Boolean(dock && itemCount > 0);
    const buttonSignature = items.map((item) => `${item.asin || ''}:${item.slug || ''}`).sort().join('|');

    if (count && count.textContent !== String(itemCount)) count.textContent = String(itemCount);
    if (visible !== lastVisibility) {
      if (dock && dock.hidden === visible) dock.hidden = !visible;
      if (visible) document.body.dataset.flowCartDockVisible = 'true';
      else delete document.body.dataset.flowCartDockVisible;
      document.dispatchEvent(new CustomEvent('flowhome:cart-dock-visibility', { detail: { visible } }));
      lastVisibility = visible;
    }
    if (buttonSignature !== lastButtonSignature) {
      syncProductButtons(items);
      lastButtonSignature = buttonSignature;
    }
  };

  // Toggle is the single state transition for shortlist buttons.
  const onAdd = (event) => {
    const button = event.currentTarget;
    const itemCountBefore = getUniqueItemCount(store.getItems());
    const items = store.toggle({
      asin: button.dataset.asin,
      slug: button.dataset.slug,
      name: button.dataset.name,
      image: button.dataset.image,
      url: button.dataset.url,
    });
    // Local transition only; the optional analytics listener applies consent and sanitization.
    // Removal, failed validation and corrupt-state no-ops must not count as additions.
    if (getUniqueItemCount(items) > itemCountBefore) {
      document.dispatchEvent(new CustomEvent('flowhome:list-added', { detail: {
        product_slug: button.dataset.productSlug || button.dataset.slug,
        category: button.dataset.category,
        cta_position: button.dataset.ctaPosition || 'content',
      } }));
    }
  };
  const addButtons = [...document.querySelectorAll('[data-flow-cart-add]')];
  addButtons.forEach((button) => button.addEventListener('click', onAdd));
  const onClear = () => store.clear();
  clearButton?.addEventListener('click', onClear);
  sync(store.initialize());
  const unsubscribe = store.subscribe(sync);
  const cleanup = () => {
    addButtons.forEach((button) => button.removeEventListener('click', onAdd));
    clearButton?.removeEventListener('click', onClear);
    unsubscribe();
    cartDockSetups.delete(document);
  };
  cartDockSetups.set(document, { cleanup });
  return cleanup;
}

export function setupCartPage() {
  const existingSetup = cartPageSetups.get(document);
  if (existingSetup) return existingSetup.cleanup;
  const store = getCartStore();
  const list = document.querySelector('[data-cart-page-items]');
  const empty = document.querySelector('[data-cart-page-empty]');
  const count = document.querySelector('[data-cart-page-count]');
  const total = document.querySelector('[data-cart-page-total]');
  const buy = document.querySelector('[data-cart-page-buy]');
  const priceCheck = document.querySelector('[data-cart-price-check]');
  const transfer = document.querySelector('[data-cart-page-transfer]');
  const help = document.querySelector('[data-transfer-help]');
  const clear = document.querySelector('[data-cart-page-clear]');
  const feedback = document.querySelector('[data-cart-page-feedback]');
  const recovery = document.querySelector('[data-cart-page-recovery]');
  const resetSavedList = document.querySelector('[data-cart-page-reset-saved-list]');

  const comparison = document.querySelector('#saved-comparison');
  const briefs = new Map(JSON.parse(comparison?.dataset?.briefs || '[]').map(b=>[b.asin,b]));
  const paths = JSON.parse(comparison?.dataset?.paths || '[]');
  const choice = new Map();
  const review = document.querySelector('[data-confirm-draft]');
  const draftStatus = document.querySelector('[data-draft-status]');
  const changeBox=document.querySelector('[data-draft-change]');
  const difference=document.querySelector('[data-draft-difference]');
  const useLatest=document.querySelector('[data-use-plan]');
  const keepList=document.querySelector('[data-keep-list]');
  const goToChange=document.querySelector('[data-review-change]');
  let source;
  let activeSpace;
  let pendingReview = false;
  const replaceChoice = (selection) => {
    choice.clear();
    selection?.forEach((qty, asin) => choice.set(asin, qty));
    pendingReview = choice.size > 0;
  };
  const knownModel = i => canTransferAmazonAsin(i.asin) && briefs.has(i.asin) && briefs.get(i.asin).slug === i.slug;
  const valid = i => knownModel(i) && !checkModel(i.slug).blocked;
  const updateTransfer = (items) => {
    const selected = items.filter(i=> valid(i) && choice.has(i.asin));
    const units = selected.reduce((n,i)=>n+choice.get(i.asin),0);
    if (!units) {
      pendingReview = false;
      source=undefined;
    }
    const change=changedPlan(activeSpace,source,items.filter(valid));
    if(change)pendingReview=true;
    if(changeBox)changeBox.hidden=!change;
    if(goToChange)goToChange.hidden=!change;
    if(useLatest)useLatest.hidden=!change?.selection;
    if(change && difference){
      const label=n=>n+(n===1?' unit':' units');
      const names=selection=>[...selection].map(([asin,count])=>count+' × '+briefs.get(asin).name).join(', ');
      difference.textContent='Your Amazon list has '+label(units)+' ('+names(choice)+'). '+
        (change.selection?'The plan now has '+label([...change.selection.values()].reduce((a,b)=>a+b,0))+' ('+names(change.selection)+').':
          'This plan is no longer available to copy. Review your saved models before continuing.');
    }
    const saved = saveDraft(activeSpace, selected.map(({asin,slug}) => ({asin,slug,count:choice.get(asin)})),source);
    if (draftStatus) draftStatus.textContent = !units ? '' : change?'Choose which quantities to keep.':pendingReview
      ? 'Check the quantities above before continuing to Amazon.'
      : saved ? 'Quantities saved for this tab. Your room plans stay separate.' : 'This browser could not save a draft. Check quantities before leaving.';
    if (review) review.hidden = !pendingReview || !!change;
    if (count) count.textContent = String(units);
    if (total) total.textContent = 'Check on Amazon';
    if (feedback) feedback.textContent = units
      ? selected.map(i=>choice.get(i.asin)+' × '+briefs.get(i.asin).name).join(' · ')
      : items.length ? 'Select a model and quantity to continue.' : '';
    if (priceCheck) {
      const active=currentLimits();
      const savedCap=active?undefined:savedSetup(activeSpace)?.cap;
      const cap=active?.cap || savedCap;
      priceCheck.hidden=!units;
      const revisit=document.querySelector('[data-cart-budget-review]');
      if(revisit)revisit.hidden=!units || Boolean(active) || Boolean(savedCap);
      priceCheck.textContent=!units?'':cap
        ? (savedCap?'Saved setup · ':'')+'Check each Amazon price against $'+cap+' per item. Confirm the total before ordering.'
        : 'Check the price of each item against your budget on Amazon before ordering.';
    }
    if (buy instanceof HTMLAnchorElement) {
      const destination = completeAmazonSelection(selected.map(i=>({asin:i.asin,count:choice.get(i.asin)})));
      if (destination && !pendingReview) {
        buy.href = destination;
        buy.removeAttribute('aria-disabled');
        buy.removeAttribute('tabindex');
        buy.classList.remove('is-disabled');
      } else {
        buy.removeAttribute('href');
        buy.setAttribute('aria-disabled', 'true');
        buy.setAttribute('tabindex', '-1');
        buy.classList.add('is-disabled');
      }
    }
  };
  const updateChoice = (event) => {
    const row = event.target.closest('[data-asin]');
    if(!row) return;
    const key=row.dataset.asin;
    const check=row.querySelector('[data-select-transfer]');
    const qty=row.querySelector('select');
    if (!check || !qty) return;
    qty.disabled = !check.checked;
    if(check.checked) choice.set(key,Number(qty.value));
    else choice.delete(key);
    updateTransfer(store.getItems());
  };
  list?.addEventListener('change',updateChoice);
  const render = (items) => {
    if (store.getNamespace() !== activeSpace) {
      activeSpace = store.getNamespace();
      replaceChoice(restoreDraft(activeSpace, items.filter(valid)));
      source=choice.size?restoreSource(activeSpace):undefined;
    }
    if (empty) empty.hidden = items.length > 0;
    const hasSelection = items.some(valid);
    if (transfer) transfer.hidden = !hasSelection;
    if (help) help.hidden = !hasSelection;
    if (clear) clear.hidden = items.length === 0;
    if (recovery) recovery.hidden = !store.getRecoveryState().hasCorruptSavedList;
    for(const key of choice.keys()) if(!items.some(i=>valid(i) && i.asin===key)) choice.delete(key);
    updateTransfer(items);
    if (comparison) {
      const known=items.filter(knownModel).map(i=>briefs.get(i.asin));
      const pair=paths.find(p=>p.slugs.length===known.length && known.every(b=>p.slugs.includes(b.slug)));
      comparison.hidden = known.length<2;
      comparison.innerHTML = pair ? `<a class="editorial-button" data-fh-track="compare_open" data-cta-position="saved_list" href="${escapeHtml(pair.href)}">Compare saved models →</a>` :
        `<details><summary class="cursor-pointer font-bold py-3 text-teal-900" data-fh-track="compare_open" data-cta-position="saved_list">Compare saved models by use and installation</summary>
        <div class="grid gap-3 md:grid-cols-2">${known.map(b=>`<article class="rounded-xl bg-white p-4"><a class="font-bold underline" href="/product/${encodeURIComponent(b.slug)}/">${escapeHtml(b.name)}</a><p>${escapeHtml(b.effort)}</p><p class="my-2">${escapeHtml(b.use)}</p><p>${escapeHtml(b.skip || b.cost)}</p></article>`).join('')}</div></details>`;
    }
    if (!list) return;
    list.innerHTML = items.map((item) => {
      const eligibility = checkModel(item.slug);
      const hold=fitHold(item.slug);
      const notice = hold ? `<div class="shopping-fit-note" data-saved-fit><strong>Saved · Check required</strong>${escapeHtml(hold.message)}
        <a class="underline" href="${escapeHtml(hold.path)}">${escapeHtml(hold.action)}</a></div>` : eligibility.message ? `<div class="shopping-fit-note" data-saved-fit>
        ${eligibility.blocked ? '<strong>Saved for research · Not selected for checkout</strong> ' : ''}${escapeHtml(eligibility.message)}
        <button type="button" data-review-limits>Edit preferences</button></div>` : '';
      const productUrl = item.url || `/product/${item.slug}/`;
      return `<article class="flow-cart-page-item" data-image-fallback-scope data-asin="${escapeHtml(item.asin || item.slug)}">
        <a href="${escapeHtml(productUrl)}" class="flow-cart-page-item__image"><img src="${escapeHtml(getLocalProductIllustration(item))}" srcset="${escapeHtml(getProductThumbnailSet(item))}" sizes="88px" alt="${escapeHtml(getIllustrationAlt(item))}" width="88" height="88" loading="lazy" decoding="async" data-fallback-src="/images/product-placeholder.svg"></a>
        <div class="min-w-0">
          <p class="text-xs text-slate-600" data-image-source-caption>${escapeHtml(getIllustrationCaption(item))}</p>
          <a href="${escapeHtml(productUrl)}" class="flow-cart-page-item__name">${escapeHtml(item.name)}</a>
          <p class="my-2 text-sm text-slate-700">${knownModel(item) ? escapeHtml(briefs.get(item.asin).pack) : isSearchOnly(item) ? 'Choose a seller before buying. This display stays on your list and won’t transfer to Amazon. <a class="font-bold underline" href="/product/google-nest-hub-2nd-gen/#store-choices">See Nest Hub options →</a>' : 'Model unavailable. Check your saved reference before buying.'}</p>
          ${item.slug===wandSlug ? '<p class="my-2 text-sm font-semibold text-teal-900">'+escapeHtml(blindReminder())+'</p>':''}
          ${notice}
          ${valid(item) ? `<div class="transfer-line"><label><input type="checkbox" data-select-transfer ${choice.has(item.asin)?'checked':''} aria-label="Select ${escapeHtml(item.name)} for Amazon"> Include</label>
          <label>Qty <select aria-label="Quantity for ${escapeHtml(item.name)}" ${choice.has(item.asin)?'':'disabled'}>${Array.from({length:9},(_,i)=>`<option ${choice.get(item.asin)===i+1?'selected':''}>${i+1}</option>`).join('')}</select></label></div>` : ''}
          <div class="flow-cart-page-item__controls mt-3">
            <button type="button" class="flow-cart-page-remove" data-cart-page-remove>Remove</button>
          </div>
        </div>
      </article>`;
    }).join('');
  };

  const confirmChoice = () => {
    const items=store.getItems();
    if (store.getNamespace() !== activeSpace || items.filter(i=>valid(i) && choice.has(i.asin)).length!==choice.size) {
      render(items);
      return;
    }
    pendingReview=false;
    updateTransfer(items);
    buy?.focus();
  };
  const usePlan = (event) => {
    const items=store.getItems();
    const lines=Array.isArray(event.detail)?event.detail:event.detail?.lines;
    const selection=reviewedDraft(lines,items.filter(valid));
    if (!selection || activeSpace!==store.getNamespace()) return;
    event.preventDefault(); // acknowledge only this local custom event
    source=copiedPlan(event.detail?.key,lines);
    replaceChoice(selection);
    render(items);
    document.dispatchEvent(new Event('flowhome:draft-updated'));
    list.querySelector('[data-select-transfer]:checked')?.focus();
  };
  const onReturn = (event) => {
    if (!event.persisted) return;
    pendingReview = choice.size > 0;
    render(store.getItems());
  };
  const onPlanChange=()=>{
    if(!source)return;
    const items=store.getItems();
    render(items);
    if(!changeBox?.hidden && location.hash==='#my-home')
      changeBox?.scrollIntoView({block:'start',behavior:'instant'});
  };
  function resolveChange(useUpdate){
    const items=store.getItems();
    if(activeSpace!==store.getNamespace())return render(items);
    const change=changedPlan(activeSpace,source,items.filter(valid));
    if(!change || (useUpdate && !change.selection))return render(items);
    if(useUpdate)replaceChoice(change.selection);
    source=useUpdate?change.source:undefined;
    pendingReview=true;
    render(items);
    document.dispatchEvent(new Event('flowhome:draft-updated'));
    review?.focus();
  }
  const applyChange=()=>resolveChange(true);
  const keepManual=()=>resolveChange(false);
  document.addEventListener?.('flowhome:plan-copies',onPlanChange);
  useLatest?.addEventListener('click',applyChange);
  keepList?.addEventListener('click',keepManual);
  window.addEventListener('pageshow', onReturn);
  review?.addEventListener('click',confirmChoice);
  list?.addEventListener('flowhome:quantities',usePlan);
  const onListClick = (event) => {
    const target = event.target.closest('button');
    const asin = target?.closest('[data-asin]')?.dataset.asin;
    if (!target || !asin) return;
    if (target.matches('[data-cart-page-remove]')) store.remove(asin);
  };
  list?.addEventListener('click', onListClick);
  const onClear = () => store.clear();
  clear?.addEventListener('click', onClear);
  const onReset = () => {
    const reset = store.resetCorruptSavedList();
    render(store.getItems());
    if (!reset && feedback) feedback.textContent = 'We could not reset the saved list. Please check your browser storage and try again.';
  };
  resetSavedList?.addEventListener('click', onReset);
  render(store.initialize());
  const unsubscribe = store.subscribe(render);
  const recheckLimits = () => {
    const items = store.getItems();
    if (items.some(i=>choice.has(i.asin) && !valid(i))) pendingReview = true;
    render(items);
  };
  const onSetupStorage=event=>{
    if(!event.key || event.key==='flowhome:setup:v1:'+activeSpace) updateTransfer(store.getItems());
  };
  window.addEventListener('storage',onSetupStorage);
  document.addEventListener?.('flowhome:setup', recheckLimits);
  document.addEventListener?.('flowhome:fit', recheckLimits);
  document.addEventListener?.('flowhome:limits', recheckLimits);
  document.addEventListener?.('flowhome:offers', recheckLimits);
  const cleanup = () => {
    window.removeEventListener('storage',onSetupStorage);
    document.removeEventListener?.('flowhome:setup', recheckLimits);
    document.removeEventListener?.('flowhome:fit', recheckLimits);
    document.removeEventListener?.('flowhome:limits', recheckLimits);
    document.removeEventListener?.('flowhome:offers', recheckLimits);
    document.removeEventListener?.('flowhome:plan-copies',onPlanChange);
    useLatest?.removeEventListener('click',applyChange);
    keepList?.removeEventListener('click',keepManual);
    window.removeEventListener('pageshow',onReturn);
    review?.removeEventListener('click',confirmChoice);
    list?.removeEventListener('flowhome:quantities',usePlan);
    list?.removeEventListener('change', updateChoice);
    list?.removeEventListener('click', onListClick);
    clear?.removeEventListener('click', onClear);
    resetSavedList?.removeEventListener('click', onReset);
    unsubscribe();
    cartPageSetups.delete(document);
  };
  cartPageSetups.set(document, { cleanup });
  return cleanup;
}

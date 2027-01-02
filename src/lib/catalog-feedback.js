import { catalogFacets, priceCoverage, recoveryQueries, normalizeCatalogText } from './catalog-filter.js';

export function priceFeedback(rows, filters) {
  const { eligible, priced, above } = priceCoverage(rows, filters);
  const visible = Boolean(filters.limit) || priced > 0;
  const missing = eligible - priced;
  let note = '';
  let reason = '';
  if (eligible && !priced) {
    note = 'No verified prices for this selection. Check the item price at the store.';
  } else if (missing) {
    note = 'Verified prices cover ' + priced + ' of ' + eligible + ' models that meet your other filters.';
  }
  if (filters.limit && eligible && above === priced) {
    const cap = '$' + filters.limit;
    if (above) reason = above === 1 ? 'One verified price is above ' + cap + '.' : 'All ' + above + ' verified prices are above ' + cap + '.';
    if (missing) reason += (reason ? ' ' : '') + 'Check ' + (missing === 1 ? 'one model' : missing + ' models') +
      ' at the store to see if ' + (missing === 1 ? 'it fits' : 'they fit') + ' your ' + cap + ' limit.';
  }
  return { visible, note, reason, missing };
}

export function showPricePaths(list, pending, feedback) {
  // For a short list, surface every otherwise eligible model. A broader
  // selection needs narrowing, not an arbitrary recommendation by name.
  const options = feedback.reason && feedback.missing <= 3
    ? pending.filter(({ missing, product }) => missing.length === 1 && missing[0] === 'price' &&
      !product.liveGenerated && /^[a-z0-9-]+$/.test(product.slug || ''))
    : [];
  const key = JSON.stringify(options.map(({ product }) => [product.slug, product.name]));
  if (list.dataset.pricePaths === key) return;
  list.dataset.pricePaths = key;
  list.hidden = !options.length;
  list.replaceChildren();
  for (const { product } of options) {
    const link = document.createElement('a');
    link.href = '/product/' + product.slug + '/';
    link.className = 'flex min-h-11 items-center justify-between gap-3 rounded-xl border border-teal-200 bg-white px-4 py-3 text-left text-sm font-bold text-teal-900 hover:bg-teal-50';
    link.textContent = 'Check ' + product.name + ' →';
    list.append(link);
  }
}

// These are routes to investigate, never unverified catalog matches.
export function decisionPath(query){
  const q=normalizeCatalogText(query);
  if(/^(?:lift ?master|chamberlain)(?: garage door opener)?$/.test(q))
    return ['The brand alone can’t confirm a fit. Find the model on your opener.','Check my garage motor','/product/meross-smart-garage-door-opener/#garage-check'];
  if(/garage/.test(q) && /home ?kit/.test(q))
    return ['Only the HomeKit version supports Apple Home. Check the logo on the box.','Check the US kit','/product/meross-smart-garage-door-opener/#garage-setup'];
  if(/\b(?:smart home )?starter kits?\b/.test(q) && !/\b(?:hue|lighting|bulbs?)\b/.test(q))
    return ['Start with one room. Check what you already own before buying a hub.','Plan your first smart home kit','/best/best-smart-home-starter-kit/'];
  if(/\bdeadbolts?\b/.test(q) && /\b(?:keep|keeping|without|existing|retrofit)\b/.test(q))
    return ['August fits over certain existing deadbolts. Check the inside hardware before replacing anything.','Compare retrofit and replacement locks','/compare/august-wifi-smart-lock-vs-schlage-encode-smart-wifi-deadbolt-vs-yale-assure-lock-2-wifi/'];
  if(/vacuum/.test(q) && /\b(?:mop|mopping)\b/.test(q) && !/\b(?:without|no|not)\b/.test(q))
    return ['The Q5+ and j7+ only vacuum. Neither can mop.','Review models with mopping required','/best/best-robot-vacuums-for-smart-homes/?floor=mop#floor-check'];
  if(/vacuum/.test(q) && /\b(?:pet|pets|hair|fur)\b/.test(q))
    return ['We haven’t verified pet hair pickup. Compare dock space, navigation and whether you need a mop.','Compare vacuum setups','/best/best-robot-vacuums-for-smart-homes/#floor-check'];
  if(/thermostat/.test(q) && /\bc ?wire\b/.test(q))
    return ['Confirm wiring and power requirements for your HVAC system before choosing a model.','Review thermostat requirements','/compare/amazon-smart-thermostat-vs-ecobee-smart-thermostat-premium/'];
  if(/\b(?:renters?|rental|apartment)\b/.test(q))
    return [/lock/.test(q)?'Check whether you can replace the deadbolt or need to keep it. Ask your landlord first.':'Check whether you can drill and where an outlet is available.','Explore removable setups','/best/best-smart-home-devices-for-renters/'];
  if(q==='echo pop')return ['Echo Pop isn’t in this catalog. Echo Dot is a different model.','Explore Echo Dot instead','/product/echo-dot-5th-gen/'];
}
export function showSuggestions(container, products, query, choose) {
  if (!container) return;
  container.replaceChildren();
  const path=decisionPath(query);
  if(path){
    const advice=document.createElement('p');
    advice.className='w-full text-sm text-slate-800';
    advice.textContent=path[0];
    const link=document.createElement('a');
    link.className='inline-flex min-h-11 items-center font-bold text-teal-900 underline';
    link.href=path[2];
    link.textContent=path[1];
    container.append(advice,link);
    return;
  }
  const suggestions = recoveryQueries(products, query);
  if (/\bwireless\b/.test(normalizeCatalogText(query)) && suggestions.some(term=>term.endsWith('camera'))) {
    const prompt=document.createElement('p');
    prompt.className='w-full text-sm font-semibold text-teal-900';
    prompt.textContent='Wi-Fi cameras can still need power. How will you power yours?';
    container.append(prompt);
  }
  for (const term of suggestions) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Search for “' + term + '”';
    button.className = 'min-h-11 rounded-lg bg-teal-50 px-3 text-sm font-bold text-teal-900 underline';
    button.addEventListener('click', () => choose(term));
    container.append(button);
  }
}

export function updateChoiceCounts(rows, filters, controls, chips) {
  const choices = Object.fromEntries(Object.entries(controls).map(([key, control]) =>
    [key, Array.from(control.options, option => option.value)]));
  const counts = catalogFacets(rows, filters, choices);
  function label(element, count) {
    element.dataset.label ??= element.textContent;
    const value = element.dataset.label + ' (' + count + ')';
    if (element.textContent !== value) element.textContent = value;
  }
  for (const [key, control] of Object.entries(controls)) {
    for (const option of control.options) label(option, counts.get(key).get(option.value));
  }
  for (const chip of chips) label(chip, counts.get('category').get(chip.dataset.catalogCategory));
  return counts;
}

export function showPending(panel, pending) {
  if (!panel) return;
  panel.hidden = !pending.length;
  const list = panel.querySelector('ul');
  const signature = JSON.stringify(pending.map(({ product, missing }) =>
    [product.slug, product.name, product.model, missing]));
  if (panel.dataset.pendingKey === signature) return;
  panel.dataset.pendingKey = signature;
  panel.querySelector('summary').textContent = 'Still to verify (' + pending.length + ')';
  list.replaceChildren();
  // Surface models with just one remaining check first. When tied, keep a
  // documented system match ahead of a model with an unknown function.
  const ordered=[...pending].sort((a,b)=>a.missing.length-b.missing.length ||
    Number(a.missing.includes('system support'))-Number(b.missing.includes('system support')));
  for (const { product, missing } of ordered) {
    const li = document.createElement('li');
    const hasPage = /^[a-z0-9-]+$/.test(product.slug || '');
    const name = document.createElement(hasPage ? 'a' : 'strong');
    name.textContent = product.name;
    if (hasPage) {
      name.href = '/product/' + product.slug + '/';
      name.className = 'font-bold text-teal-900 underline';
    }
    li.append(name, ' · Check ' + missing.join(' and '));
    list.append(li);
  }
}

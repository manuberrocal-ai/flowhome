import { catalogFacets, recoveryQueries } from './catalog-filter.js';

export function showSuggestions(container, products, query, choose) {
  if (!container) return;
  container.replaceChildren();
  for (const term of recoveryQueries(products, query)) {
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

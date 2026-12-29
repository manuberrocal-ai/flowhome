import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { catalogDecision, priceCoverage } from '../src/lib/catalog-filter.js';
import { priceFeedback, showPricePaths } from '../src/lib/catalog-feedback.js';

const item = (price, slug = 'camera-a', extra = {}) => ({
  product: { name: 'Camera Indigo', slug, category: 'security-camera', systems: 'alexa', ...extra },
  price, inStock: true,
});
const filters = { category: 'security-camera', system: 'alexa', limit: '50' };

test('no prices hides an unused cap while an incoming or expired cap stays visible and binding', () => {
  const rows = [item(NaN), item(undefined), item(0), item(-10), item(Infinity)];
  assert.equal(priceFeedback(rows, {}).visible, false);
  const feedback = priceFeedback(rows, filters);
  assert.equal(feedback.visible, true);
  assert.match(feedback.reason, /5 models.*\$50/);
  assert.doesNotMatch(feedback.reason, /above/);
  for (const model of rows) assert.deepEqual(catalogDecision(model, filters), ['price']);
  assert.equal(filters.limit, '50');
});

test('fresh prices expose the filter and the exact boundary counts as a match', () => {
  const rows = [item(50), item(51), item(NaN)];
  assert.equal(priceFeedback(rows, {}).visible, true);
  assert.deepEqual(priceCoverage(rows, filters), { eligible:3, priced:2, above:1 });
  assert.equal(priceFeedback(rows, filters).reason, '');
  assert.deepEqual(catalogDecision(rows[0], filters), []);
  assert.equal(catalogDecision(rows[1], filters), null);
  const partial = priceFeedback(rows.slice(1), filters);
  assert.match(partial.reason, /above \$50.*one model/);
  assert.match(partial.note, /1 of 2/);
  assert.equal(priceFeedback([item(200)], filters).missing, 0);
  assert.equal(priceFeedback([item(200)], filters).note, '');
});

test('stock, category, system evidence and search are still required to qualify', () => {
  const rows = [item(NaN), { ...item(10), inStock:false }, item(20, 'other', { systems:'google' }),
    item(30, 'outlet', { category:'smart-plug' }), item(40, 'bell', { name:'Doorbell' })];
  const selection = { ...filters, query:'indigo', stock:true };
  assert.deepEqual(priceCoverage(rows, selection), { eligible:1, priced:0, above:0 });
  assert.equal(priceFeedback(rows, { ...selection, query:'zzz' }).reason, '');
});

test('direct paths include only price-only candidates with static profiles, and clear on recovery', () => {
  const links = [];
  const list = { dataset:{}, replaceChildren(){ links.length = 0; }, append(link){ links.push(link); } };
  const saved = globalThis.document;
  globalThis.document = { createElement: () => ({}) };
  try {
    const unknown = item(NaN);
    const pending = [
      { product:unknown.product, missing:['price'] },
      { product:item(NaN, 'wrong').product, missing:['price','system support'] },
      { product:item(NaN, 'live', { liveGenerated:'live' }).product, missing:['price'] },
      { product:item(NaN, '../outside').product, missing:['price'] },
    ];
    showPricePaths(list, pending, priceFeedback([unknown], filters));
    assert.deepEqual(links.map(link=>link.href), ['/product/camera-a/']);
    showPricePaths(list, pending, priceFeedback(Array(4).fill(unknown), filters));
    assert.equal(links.length, 0);
    showPricePaths(list, pending, priceFeedback([unknown], filters));
    showPricePaths(list, [], priceFeedback([item(44)], filters));
    assert.equal(links.length, 0);
    assert.equal(list.hidden, true);
  } finally { globalThis.document = saved; }
});

test('empty deals offers working setup paths without implying up-to-date seller prices', () => {
  const html = readFileSync(new URL('../src/pages/deals/index.astro',import.meta.url),'utf8');
  assert.doesNotMatch(html, /recent price checks/i);
  assert.match(html, /data-deals-empty/);
  for (const task of ['automate-blinds','smart-lamp','front-door']) assert.ok(html.includes('/plans/'+task+'/'));
});

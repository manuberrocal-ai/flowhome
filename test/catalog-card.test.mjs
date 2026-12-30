import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { parse } from 'yaml';
import { catalogBenefit, catalogFunctions } from '../src/lib/catalog-card.ts';
import { documentedRole } from '../src/lib/buying-fit.ts';

const dir = new URL('../src/content/products/', import.meta.url);
const products = readdirSync(dir).filter(file => file.endsWith('.yaml'))
  .map(file => parse(readFileSync(new URL(file, dir), 'utf8'))).filter(p => p.catalogActive);
const systems = { alexa: 'Alexa', google: 'Google Assistant', apple: 'Apple Home', smartthings: 'SmartThings' };

test('catalog shopping cues are concise and depend on the reviewed listing and cited use case', () => {
  assert.ok(products.length > 0);
  for (const product of products) {
    const cue = catalogBenefit(product);
    assert.ok(cue && cue.length <= 100, product.slug);
    assert.doesNotMatch(cue, /\$|best seller|in stock/i);
    assert.equal(catalogBenefit({ ...product, asin: 'OTHER' }), undefined);
    assert.equal(catalogBenefit({ ...product, model: 'US-REV-2' }), undefined);
    for (const change of [{ useCase: 'An unrelated claim' }, { sources: [] }, { market: 'GB' }]) {
      const decisionSummary = { ...product.decisionSummary, ...change };
      assert.equal(catalogBenefit({ ...product, decisionSummary }), undefined);
    }
  }
});

test('each named system retains its documented action and any required setup', () => {
  for (const product of products) {
    const groups = catalogFunctions(product);
    const expected = documentedRole(product)?.systems.split(' ').map(key => systems[key]) ?? [];
    assert.deepEqual(groups.flatMap(group => group.names).sort(), expected.sort(), product.slug);
    for (const [key, name] of Object.entries(systems)) {
      const original = documentedRole(product, key);
      const match = groups.find(group => group.names.includes(name));
      assert.equal(match?.action, original?.function, product.slug);
    }
    assert.deepEqual(catalogFunctions({ ...product, compatibilityVerificationEnabled: true }), []);
    assert.deepEqual(catalogFunctions({ ...product, asin: 'OTHER' }), []);
  }
});

test('every catalog card shows the setup warning before optional details and the retailer link', () => {
  const card = readFileSync(new URL('../src/components/ProductCard.astro', import.meta.url), 'utf8');
  const order = ['class="catalog-benefit"', 'data-critical-setup', 'class="catalog-evidence"', 'data-package', 'data-fh-amazon-cta'];
  const offsets = order.map(token => card.indexOf(token));
  assert.ok(offsets.every((offset, index) => offset >= 0 && (!index || offset > offsets[index-1])));
  assert.match(card, /data-flow-cart-add/);
});

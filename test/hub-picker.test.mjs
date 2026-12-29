import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { parse } from 'yaml';
import { hubChoice, hubChoices, hubGuidePath, hubGuideSlug } from '../src/lib/hub-picker.ts';

const content = new URL('../src/content/', import.meta.url);
const read = name => readFileSync(new URL(name, content), 'utf8');
const products = readdirSync(new URL('products/', content)).filter(name => name.endsWith('.yaml'))
  .map(name => parse(read('products/' + name)));
const guide = parse(read('best-of/' + hubGuideSlug + '.yaml'));

test('the hub picker matches three active models and their own review and manufacturer references', () => {
  assert.equal(hubGuidePath, '/best/' + guide.slug + '/');
  assert.equal(guide.category, 'smart-hub');
  assert.equal(new Set(hubChoices.map(choice => choice.id)).size, 3);
  assert.deepEqual(products.filter(hubChoice).map(p => p.slug).sort(), [...guide.productSlugs].sort());
  for (const choice of hubChoices) {
    const matched = products.filter(p => hubChoice(p) === choice);
    assert.equal(matched.length, 1, choice.slug);
    const [p] = matched;
    assert.ok(guide.reviewSlugs.includes(p.slug + '-review'));
    assert.equal(parse(read('reviews/' + p.slug + '-review.md').split('---')[1]).productSlug, p.slug);
    assert.equal(new URL(p.affiliateUrl).pathname, '/dp/' + p.asin);
    assert.ok(guide.sources.some(entry => entry.url === choice.source));
  }
});

test('a retired, missing, renamed or replaced item cannot inherit a hub recommendation', () => {
  assert.equal(hubChoice(), undefined);
  for (const p of products.filter(hubChoice)) {
    for (const field of ['slug', 'asin', 'brand', 'model', 'category', 'catalogActive']) {
      assert.equal(hubChoice({...p, [field]: undefined}), undefined, field);
      assert.equal(hubChoice({...p, [field]: field === 'catalogActive' ? false : p[field] + '-2'}), undefined, field);
    }
  }
});

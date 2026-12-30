import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { parse } from 'yaml';
import { hubChoice, hubChoices, hubComparison, hubGuidePath, hubGuideSlug, p1SetupPath } from '../src/lib/hub-picker.ts';
import { packageNote } from '../src/lib/buying-fit.ts';

const content = new URL('../src/content/', import.meta.url);
const read = name => readFileSync(new URL(name, content), 'utf8');
const products = readdirSync(new URL('products/', content)).filter(name => name.endsWith('.yaml'))
  .map(name => parse(read('products/' + name)));
const guide = parse(read('best-of/' + hubGuideSlug + '.yaml'));

test('device shortcuts follow each verified hub card and reject duplicates, omissions and regional substitutions',()=>{
  const rows=products.filter(hubChoice);
  for(const order of [rows,[...rows].reverse()]){
    assert.deepEqual(hubComparison(order).map(c=>c.slug),order.map(p=>p.slug));
    assert.equal(new Set(hubComparison(order).map(c=>c.accessory)).size,3);
  }
  assert.equal(hubComparison(rows.slice(1)),undefined);
  assert.equal(hubComparison([rows[0],rows[0],rows[2]]),undefined);
  assert.equal(hubComparison([...rows,rows[0]]),undefined);
  const v3=rows.find(p=>p.brand==='Aeotec');
  assert.match(packageNote(v3),/GP-AEOHUBV3US.*Aeotec Hub 2 lacks Z-Wave/);
  for(const change of [{model:'GP-AEOHUBV4US'},{model:'GP-AEOHUBV3EU'},{catalogActive:false},{asin:'OTHER'}]){
    const altered={...v3,...change};
    assert.equal(hubComparison(rows.map(p=>p===v3?altered:p)),undefined);
    assert.doesNotMatch(packageNote(altered),/lacks Z-Wave/);
  }
  for(const p of products.filter(p=>p!==v3))assert.doesNotMatch(packageNote(p),/lacks Z-Wave/);
});

test('the separate P1 setup link requires one matching active sensor and never changes hub rankings', () => {
  const sensor = products.find(p => p.slug === 'aqara-motion-sensor-p1');
  assert.equal(p1SetupPath(products), '/product/aqara-motion-sensor-p1/#installation-checks');
  assert.equal(hubChoice(sensor), undefined);
  assert.equal(p1SetupPath([]), undefined);
  assert.equal(p1SetupPath([...products, sensor]), undefined);
  for (const field of ['slug', 'asin', 'brand', 'model', 'category', 'catalogActive']) {
    assert.equal(p1SetupPath([{...sensor, [field]: undefined}]), undefined, field);
    assert.equal(p1SetupPath([{...sensor, [field]: field === 'catalogActive' ? false : 'other'}]), undefined, field);
  }
});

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

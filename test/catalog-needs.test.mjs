import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { parse } from 'yaml';
import { homeNeeds, needForProduct, readNeed, writeNeed } from '../src/lib/catalog-needs.ts';
import { catalogDecision, catalogFacets } from '../src/lib/catalog-filter.js';
import { documentedRole } from '../src/lib/buying-fit.ts';

const dir = new URL('../src/content/products/',import.meta.url);
const products = readdirSync(dir).filter(f=>f.endsWith('.yaml'))
  .map(f=>parse(readFileSync(new URL(f,dir),'utf8'))).filter(p=>p.catalogActive);
const eligible = need=>products.filter(p=>needForProduct(p)===need);

test('the six tasks resolve to current products and the shelf shows relevant art',()=>{
  const expected = { porch:3, lighting:6, floors:2, blinds:1, entry:4, climate:2 };
  for (const n of homeNeeds) {
    const matched=eligible(n.key);
    assert.equal(matched.length,expected[n.key],n.key);
    assert.ok(matched.some(p=>p.slug===n.image), n.key);
  }
  assert.equal(new Set(homeNeeds.map(n=>n.key)).size,6);
});

test('a porch requires a reviewed outdoor camera, never an indoor C120 or an unrelated model',()=>{
  const candidates=eligible('porch');
  assert.deepEqual(candidates.map(p=>p.slug).sort(),['arlo-essential-outdoor-camera','blink-outdoor-4','tapo-c120-security-camera']);
  assert.equal(needForProduct(products.find(p=>p.slug==='eufy-security-indoor-cam-c120')),undefined);
  for(const p of candidates) {
    assert.equal(needForProduct({...p,asin:'CHANGED'}),undefined);
    assert.equal(needForProduct({...p,model:'CHANGED'}),undefined);
    assert.equal(needForProduct({...p,decisionSummary:{...p.decisionSummary,useCase:'An indoor camera.'}}),undefined);
    assert.equal(needForProduct({...p,decisionSummary:{...p.decisionSummary,sources:[]}}),undefined);
  }
});

test('task URLs round-trip without altering buyer constraints or campaign attribution',()=>{
  const key='category=security-camera&system=alexa&limit=50&q=camera&utm_source=demo';
  const params=new URLSearchParams(key);
  for(const n of homeNeeds) {
    writeNeed(params,n.key);
    assert.equal(readNeed(params),n);
    writeNeed(params,'');
    assert.equal(params.toString(),key);
  }
  assert.equal(readNeed(new URLSearchParams('need=unknown')),undefined);
  writeNeed(params,'unknown');
  assert.ok(!params.has('need'));
});

test('the scoped rows also drive search counts and unmet evidence, never fabricated prices',()=>{
  const rows=eligible('porch').map(p=>({product:{...p,systems:documentedRole(p)?.systems}}));
  const filters={query:'c120'};
  const counts=catalogFacets(rows,filters,{category:['','security-camera','smart-lock']}).get('category');
  assert.deepEqual([...counts.values()],[1,1,0]);
  const [match]=rows.filter(row=>catalogDecision(row,filters)?.length===0);
  assert.equal(match.product.slug,'tapo-c120-security-camera');
  assert.deepEqual(catalogDecision(match,{...filters,limit:'50'}),['price']);
});

test('all task links have static filters, a result target and a single comparison mount',()=>{
  const page=readFileSync(new URL('../src/pages/products/index.astro',import.meta.url),'utf8');
  const css=readFileSync(new URL('../src/styles/catalog-needs.css',import.meta.url),'utf8');
  assert.equal(page.match(/<CardCompare models=\{compareModels\}\s*\/>/g)?.length,1);
  assert.match(page,/id="catalog-results"/);
  for (const {key} of homeNeeds) {
    assert.ok(css.includes('#need-'+key+':target'));
    assert.ok(css.includes('[data-home-need="'+key+'"]'));
  }
});

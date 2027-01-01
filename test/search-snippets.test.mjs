import assert from 'node:assert/strict';
import test from 'node:test';
import { categorySnippet, productSnippet } from '../src/lib/search-snippets.ts';
import { readProducts } from '../scripts/lib/content-utils.mjs';

test('shopping snippets use the live model identity and never leak to another model',()=>{
  const selected=readProducts().filter(p=>productSnippet(p));
  assert.deepEqual(selected.map(p=>p.slug).sort(),['tp-link-kasa-smart-light-switch-hs200','yale-assure-lock-2-wifi']);
  for(const p of selected){
    assert.equal(productSnippet({...p,asin:'B000000000'}),undefined);
    assert.equal(productSnippet({...p,slug:'another-model'}),undefined);
  }
  assert.match(productSnippet(selected.find(p=>p.slug.startsWith('tp-link'))).description,/neutral wire/);
  assert.match(productSnippet(selected.find(p=>p.slug.startsWith('yale'))).description,/Wi-Fi module/);
});

test('each selected category and product has its own buying question and no price or stock claims',()=>{
  const entries=['garage-door-opener','motion-sensor','security-camera','smart-blinds','smart-hub','smart-speaker','smart-thermostat'].map(categorySnippet);
  entries.push(...readProducts().map(productSnippet).filter(Boolean));
  assert.equal(entries.length,9);
  assert.equal(categorySnippet('smart-lock'),undefined);
  for(const field of ['title','description'])assert.equal(new Set(entries.map(e=>e[field])).size,9);
  for(const {title,description} of entries){
    assert.match(title,/ \| FlowHome$/);
    assert.ok(title.length<=65 && description.length<=160 && description.length>=100);
    assert.doesNotMatch(description,/\$|in stock|guaranteed|we tested|lowest price/i);
  }
});

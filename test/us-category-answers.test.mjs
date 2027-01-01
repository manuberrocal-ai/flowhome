import test from 'node:test';
import assert from 'node:assert/strict';
import {categoryPaths} from '../src/lib/category-paths.ts';
import {categorySnippet} from '../src/lib/search-snippets.ts';

test('US category answers accompany the relevant model or fit check',()=>{
  const cases=[
    ['security-camera',/Tapo C120.*adapter indoors.*eufy Indoor Cam C120/,'#porch'],
    ['motion-sensor',/Aqara Zigbee 3\.0/,'aqara-motion-sensor-p1'],
    ['smart-hub',/each model.*Zigbee or Matter/,'aqara-hub-m2'],
    ['smart-blinds',/wand.*horizontal blinds/,'#wand'],
    ['smart-speaker',/Echo Dot.*Echo Show/,'echo-show-8'],
    ['smart-thermostat',/installed cost after rebates/,'/calculator/'],
    ['garage-door-opener',/MSG100.*motor.*accessory/,'#garage-check'],
  ];
  for(const [slug,fact,check] of cases){
    const {answer,question,choices}=categoryPaths(slug);
    assert.ok(categorySnippet(slug));
    assert.match(question,/\?$/);
    assert.match(answer,fact);
    assert.ok(answer.length<=165 && choices.some(([, , ,path])=>path.includes(check)));
    assert.doesNotMatch(answer,/in stock|guaranteed|we tested|lowest price/i);
  }
  assert.equal(categoryPaths('smart-plug')?.answer,undefined);
  assert.equal(categoryPaths('constructor'),undefined);
});

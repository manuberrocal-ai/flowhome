import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { describeScenario, example, thermostatSavings } from '../src/lib/thermostat-savings.js';
import { thermostatChoice } from '../src/lib/thermostat-choices.ts';

test('annual HVAC portion only, installed cost inclusive, one rebate, USD', () => {
  assert.deepEqual(thermostatSavings(example), { status:'ok', upfront:240, annual:96, net:48, ceiling:288, months:30 });
  assert.equal(thermostatSavings({...example,spend:1.05,percent:33.33}).ceiling,1.04);
  assert.deepEqual(thermostatSavings({...example, installed:270, rebate:30}), thermostatSavings(example));
  assert.equal(describeScenario({...example, installed:288}).outcome,'Break-even after 3 years.');
  assert.equal(describeScenario({...example, installed:288.01}).time,'37 months');
  assert.equal(describeScenario({...example, installed:288.01}).outcome,'Still $0.01 to recover after 3 years.');
  assert.equal(describeScenario({...example, installed:576}).coverage,50);
  assert.equal(describeScenario({...example, spend:500, percent:4}).guidance,'For a 3-year payback, keep your total after rebates at or below $60.00.');
});

test('do not claim a fast return if the home already has an efficient schedule', () => {
  for(const input of [{...example,percent:0},{...example,spend:0}]) {
    assert.equal(thermostatSavings(input).months,null);
    assert.equal(describeScenario(input).time,'No payback');
    assert.match(describeScenario(input).guidance,/Keep your current/);
  }
  assert.equal(describeScenario({...example,rebate:240}).time,'No upfront cost');
  assert.equal(describeScenario({...example,installed:0,percent:0}).coverage,0);
  assert.equal(describeScenario({...example,spend:0.01,percent:0.01}).time,'Over 100 years');
  assert.equal(describeScenario({...example,spend:0.01,percent:0.01}).savings,'under $0.01');
  assert.equal(describeScenario({...example,installed:0.01}).time,'1 month');
});

test('resolve cents, whole months and invalid input before display', () => {
  for (const key of Object.keys(example)) for(const wrong of [undefined,null,'60',NaN,Infinity,0.001,-1,1000001]) {
    assert.equal(describeScenario({...example,[key]:wrong}),null);
  }
  assert.equal(thermostatSavings({...example,percent:100.01}).status,'invalid');
  assert.equal(thermostatSavings({...example,rebate:240.01}).status,'rebate');
  assert.equal(thermostatSavings({...example,installed:280.30,rebate:40.30}).upfront,240);
  assert.equal(thermostatSavings({...example,spend:12,percent:100,installed:1.01}).months,2);
  assert.equal(thermostatSavings({...example,spend:12,percent:100,installed:1}).months,1);
});

test('only exact active thermostats with US installation evidence and approved seller links qualify', () => {
  for (const slug of ['amazon-smart-thermostat','ecobee-smart-thermostat-premium']) {
    const p=parse(readFileSync(new URL('../src/content/products/'+slug+'.yaml',import.meta.url),'utf8'));
    assert.equal(thermostatChoice(p).product.slug,slug);
    assert.ok(thermostatChoice(p).guide.startsWith('https://'));
    for(const invalid of [
      {slug:'another'},{model:'unknown'},{asin:'B000000000'},{catalogActive:false},
      {category:'smart-hub'},{affiliateUrl:''},{affiliateUrl:p.affiliateUrl+'&other=1'},
      {installation:null},{installation:{...p.installation, market:'CA'}},
    ]) assert.equal(thermostatChoice({...p,...invalid}),undefined);
  }
});

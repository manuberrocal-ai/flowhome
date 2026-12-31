import test from 'node:test';
import assert from 'node:assert/strict';
import { selectionLabel } from '../src/lib/selection-store.ts';
import { approvedDestination, nestReference } from '../src/lib/amazon-options.ts';

const lamp={slug:'wyze-bulb-color',asin:'B08WZN4JW2'};
const nest={slug:'google-nest-hub-2nd-gen',asin:nestReference};
const href=approvedDestination(lamp);

test('the active device keeps the exact Amazon product and tag',()=>{
  assert.equal(selectionLabel(lamp,lamp,href),'Price on Amazon');
  assert.equal(selectionLabel(lamp,lamp,href.replace('flowhomedev-20','another-20')),undefined);
  assert.equal(selectionLabel(lamp,lamp,href.replace('www.amazon.com','example.org')),undefined);
});
test('a stale, partial or mismatched room offer never becomes a shortcut',()=>{
  for(const offer of [nest,{}, {slug:lamp.slug}, {asin:lamp.asin}, {...lamp,slug:nest.slug}, {...lamp,asin:nest.asin}]){
    assert.equal(selectionLabel(lamp,offer,href),undefined);
  }
  assert.equal(selectionLabel(lamp,lamp,''),undefined);
  assert.equal(selectionLabel({}, {}, href),undefined);
});
test('Nest uses a seller search, never the retired listing',()=>{
  assert.equal(selectionLabel(nest,nest,approvedDestination(nest)),'Search Amazon');
  assert.equal(selectionLabel(nest,nest,href.replace(lamp.asin,nest.asin)),undefined);
});

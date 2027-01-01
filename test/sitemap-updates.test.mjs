import assert from 'node:assert/strict';
import test from 'node:test';
import {serializeSitemapEntry} from '../scripts/config/sitemap-updates.mjs';

const routes = [
  '/best/best-smart-security-basics/',
  '/calculator/',
  '/', '/best/best-alexa-smart-home-devices/', '/best/best-smart-home-starter-kit/',
  '/compare/smart-plug-vs-smart-bulb/', '/plans/automate-blinds/', '/plans/front-door/',
  '/plans/smart-lamp/', '/compare/eufy-security-indoor-cam-c120-vs-tapo-c120-security-camera/',
  '/product/tapo-c120-security-camera/',
];

test('reviewed changes keep their own UTC date on rebuilds without changing the URL or alternates', () => {
  for (const path of routes) {
    const item = Object.freeze({url:'https://flowhome.dev'+path,links:[]});
    const actual = serializeSitemapEntry(item);
    assert.deepEqual(actual,{...item,lastmod:'2026-12-29'});
    assert.equal(new Date(actual.lastmod).toISOString().slice(0,10),actual.lastmod);
    assert.deepEqual(serializeSitemapEntry(actual),actual);
  }
});

test('the guide directory and the hub guide carry the date of their new setup paths', () => {
  for (const path of ['/best/', '/best/best-smart-hubs-for-matter-zigbee/']) {
    assert.equal(serializeSitemapEntry({url:'https://flowhome.dev'+path}).lastmod,'2026-12-30');
  }
});

test('migration and installation guidance update only the two affected pages', () => {
  const root = 'https://flowhome.dev/review/';
  assert.equal(serializeSitemapEntry({url:root+'aeotec-smartthings-hub-review/'}).lastmod,'2027-01-01');
  assert.equal(serializeSitemapEntry({url:'https://flowhome.dev/product/meross-smart-garage-door-opener/'}).lastmod,'2027-01-01');
  assert.equal(serializeSitemapEntry({url:'https://flowhome.dev/product/aeotec-smartthings-hub/'}).lastmod,'2026-12-30');
  assert.equal(serializeSitemapEntry({url:root+'aqara-hub-m2-review/'}).lastmod,undefined);
});

test('unreviewed pages and campaign variants never inherit an update date', () => {
  for (const url of [
    'https://flowhome.dev/reviews/', 'https://flowhome.dev/cart/',
    'https://flowhome.dev/plans/front-door', 'https://flowhome.dev/plans/front-door/#cable',
    'https://flowhome.dev/product/tapo-c120-security-camera/?view=nest-view',
    'https://example.com/plans/front-door/', 'http://flowhome.dev/',
  ]) {
    const item={url};
    assert.equal(serializeSitemapEntry(item),item);
    assert.equal(item.lastmod,undefined);
  }
});

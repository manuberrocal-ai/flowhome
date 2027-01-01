import assert from 'node:assert/strict';
import test from 'node:test';
import {serializeSitemapEntry, watchVideoEntry} from '../scripts/config/sitemap-updates.mjs';

test('video entries reuse each canonical watch page without creating duplicate URLs', () => {
  for (const [id,seconds] of [['meross-msg100',22],['tapo-eufy-c120',16]]) {
    const url = 'https://flowhome.dev/watch/' + id + '/';
    const file = 'https://flowhome.dev/video/' + id;
    const v = {'@type':'VideoObject',url,contentUrl:file+'.mp4',thumbnailUrl:file+'.jpg',
      duration:'PT'+seconds+'S',name:'Guide',description:'Choose a model & check fit.'};
    const html = data => '<script type="application/ld+json">'+JSON.stringify(data)+'</script>';
    assert.deepEqual(watchVideoEntry(url,html({'@type':'WebPage'})+html(v)),{
      title:v.name,description:v.description,content_loc:v.contentUrl,thumbnail_loc:v.thumbnailUrl,duration:seconds,
    });
    for (const bad of ['',html(v)+html(v),...[
      {url:url+'?other=1'},{contentUrl:'https://example.com/a.mp4'},{thumbnailUrl:file+'.mp4'},
      {description:''},{name:' '},{duration:'PT0S'},{duration:'PT28801S'},{duration:'16'},
    ].map(change=>html({...v,...change}))]) assert.throws(()=>watchVideoEntry(url,bad));
    for (const variant of [url+'?utm_source=youtube',url+'#film',url.replace('flowhome.dev','example.com')]) {
      const item={url:variant};
      assert.equal(serializeSitemapEntry(item),item);
    }
  }
});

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

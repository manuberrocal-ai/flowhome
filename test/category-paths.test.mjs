import assert from 'node:assert/strict';
import {readFileSync,readdirSync,existsSync} from 'node:fs';
import test from 'node:test';
import {categoryPaths} from '../src/lib/category-paths.ts';
import {serializeSitemapEntry} from '../scripts/config/sitemap-updates.mjs';

const file=path=>new URL('../'+path,import.meta.url);
const categories=readdirSync(file('src/content/categories')).filter(s=>s.endsWith('.yaml')).map(s=>s.slice(0,-5));
const icons=readFileSync(file('src/components/RoomIcon.astro'),'utf8');
test('every catalog category offers distinct editorial paths and an actual room image',()=>{
  for(const slug of categories){
    const pick=categoryPaths(slug);
    assert.ok(pick,slug);
    assert.ok(pick.question.endsWith('?'));
    assert.ok(pick.choices.length>=2);
    assert.equal(new Set(pick.choices.map(r=>r[3])).size,pick.choices.length);
    for(const w of [640,1200])assert.ok(existsSync(file('public/images/editorial/'+pick.room+'-'+w+'.webp')));
    for(const [icon,label,hint,href] of pick.choices){
      assert.ok(icons.includes(' '+icon+':')||icons.includes("'"+icon+"':"),icon);
      assert.ok(label.length>3&&hint.length>10);
      assert.match(href,/^\/(?:calculator|(?:compare|product|plans|best|review)\/[a-z0-9-]+)\/(?:#[a-z0-9-]+)?$/);
    }
    const url='https://flowhome.dev/category/'+slug+'/';
    assert.equal(serializeSitemapEntry({url}).lastmod,'2026-12-30');
    assert.equal(serializeSitemapEntry({url:url+'#models'}).lastmod,undefined);
  }
  assert.equal(categoryPaths('constructor'),undefined);
  assert.equal(categoryPaths('missing'),undefined);
});
test('preserve porch, battery and indoor intent without relying on referral parameters',()=>{
  const links=Object.fromEntries(categoryPaths('security-camera').choices.map(([k,,,href])=>[k,href]));
  assert.equal(links.camera,'/compare/eufy-security-indoor-cam-c120-vs-tapo-c120-security-camera/');
  assert.equal(links.cable,links.camera+'#porch');
  assert.equal(links.battery,'/compare/blink-outdoor-4-vs-arlo-essential-outdoor-camera/');
  const shades=categoryPaths('smart-blinds').choices.map(x=>x[3]);
  assert.deepEqual(shades,['/plans/automate-blinds/#wand','/plans/automate-blinds/#window-types']);
});

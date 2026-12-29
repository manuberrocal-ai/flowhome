import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { hasSection, sectionIds, resolveInternalLink } from '../scripts/qa/seo-audit.mjs';
import { c120Path } from '../src/lib/c120.ts';
import { cameras, cameraLink } from '../src/lib/camera-kit.ts';
import { roomPreset } from '../src/lib/room-routes.ts';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');

test('the home guide chooser remains a direct link with or without the room simulator', () => {
  const home = read('src/pages/index.astro');
  assert.match(home, /href="#buying-guides"/);
  assert.match(home, /<nav [^>]*id="buying-guides"[^>]*tabindex="-1"/);
  assert.ok(home.indexOf('id="buying-guides"') > home.indexOf('class="v4-path-strip"'));
  assert.match(home, /guides\.map[\s\S]*?<a href=\{href\}>/);
  const links = home.slice(home.indexOf('const guides ='), home.indexOf('const needs ='));
  for (const href of ['/best/best-alexa-smart-home-devices/', 'c120Path', '/product/tapo-c120-security-camera/#nest-view',
    '/plans/automate-blinds/', '/plans/smart-lamp/', '/plans/front-door/']) assert.ok(links.includes(href), href);
  assert.equal(c120Path, '/compare/eufy-security-indoor-cam-c120-vs-tapo-c120-security-camera/');
  assert.doesNotMatch(links, /amazon\.com|affiliate_click|retailer_click/);
});

test('camera presets and guide alternatives use the same compatible destinations', () => {
  const fallback = read('src/components/StudioFallback.astro');
  assert.match(fallback, /roomDestination\(data.slug\)/);
  assert.match(fallback, /#studio\[inert\]\) ~ \.studio-fallback:target/);
  assert.match(fallback, /#studio\[inert\]:target\) ~ \.studio-default/);
  assert.match(read('src/components/SetupStudio.astro'), /<section id="studio"[^>]* inert>/);
  assert.match(read('src/lib/setup-studio.ts'), /root\.removeAttribute\('inert'\)/);
  for (const [id, system] of [['camera', 'alexa'], ['tapo', 'alexa'], ['tapo', 'google']]) {
    const href = cameraLink(cameras[id], system);
    assert.ok(fallback.includes("cameraLink(cameras." + id + ", '" + system + "')"));
    assert.deepEqual(roomPreset(href.slice(1)), { mode:'camera', pick:id, system });
  }
  assert.equal(cameraLink(cameras.camera, 'google'), '');
  assert.doesNotMatch(fallback, /amazon\.com|data-fh-amazon-cta|data-fh-track/);
});

test('a page existing is insufficient when the requested section is absent from the HTML', () => {
  const ids = sectionIds(`<section id="studio-model-lamp"></section><h2 id='café'></h2>
    <!-- <div id="old"></div> --><script>const s = '<b id="stale">';</script>
    <a data-id="alias" href="#missing">Missing</a><div id=nest-view></div>`);
  const matches = value => hasSection(ids, resolveInternalLink(value, '/plans/smart-lamp/').hash);
  assert.ok(matches('/#studio-model-lamp'));
  assert.ok(matches('#caf%C3%A9'));
  assert.ok(matches('#nest-view:~:text=limits'));
  assert.ok(matches('#top'));
  for (const hash of ['#missing', '#studio-model-outlet', '#old', '#stale', '#alias', '#nest-View', '#%AB']) {
    assert.equal(matches(hash), false, hash);
  }
});

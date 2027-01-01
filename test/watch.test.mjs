import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile, stat } from 'node:fs/promises';
import { requiredSchemaTypes, videoIssues } from '../scripts/qa/seo-audit.mjs';

const path = '/watch/example/';
test('secondary video links keep the camera and garage checks and follow the first purchase option', async () => {
  const read = file => readFile(new URL('../src/' + file, import.meta.url), 'utf8');
  const prompt = await read('components/BuyingVideoPrompt.astro');
  assert.match(prompt, /<a class="video-prompt" href=\{watchPath\(id\)\}/);
  assert.match(prompt, /\{\s*seconds\s*\}\s*=\s*buyingVideos\[id\]/);
  assert.doesNotMatch(prompt, /<video|<script|utm_|amazon\.com/);
  const product = await read('pages/product/[slug].astro');
  assert.match(product, /data-cta-position="profile_first"[\s\S]*?showPair && <BuyingVideoPrompt id="tapo-eufy-c120"/);
  const category = await read('pages/category/[slug].astro');
  assert.match(category, /<ProductCard[\s\S]*?isGarageKit\(products\[0\]\.data\) && <BuyingVideoPrompt id="meross-msg100"/);
  const guide = await read('pages/best/[slug].astro');
  assert.match(guide, /href=\{garagePath\}[\s\S]*?isSecurityGuide && products\.some\(p=>p\.data\.catalogActive && isGarageKit\(p\.data\)\) &&\s+<BuyingVideoPrompt id="meross-msg100"/);
});
const html = '<video controls src="/video/test.mp4" poster="/video/test.jpg"></video>';
const files = new Set(['/video/test.mp4', '/video/test.jpg']);
const video = {
  name:'Example guide', description:'Check the model', url:'https://flowhome.dev/watch/example/',
  contentUrl:'https://flowhome.dev/video/test.mp4', thumbnailUrl:'https://flowhome.dev/video/test.jpg',
  uploadDate:'2026-12-29', duration:'PT16S',
};
test('watch pages require matching, crawlable video files and a user controlled player', () => {
  assert.deepEqual(requiredSchemaTypes(path), ['VideoObject']);
  assert.deepEqual(videoIssues(path, video, html, files), []);
  for (const patch of [{name:''},{description:''},{url:'https://example.org/'},{duration:'PT0S'},
    {uploadDate:'2026-02-30'},{thumbnailUrl:'https://flowhome.dev/video/old.jpg'},{contentUrl:'http://example.org/test.mp4'}]) {
    assert.ok(videoIssues(path, {...video,...patch}, html, files).length);
  }
  for (const tag of ['', html + html, html.replace('controls','autoplay'), html.replace('controls','')]) {
    assert.ok(videoIssues(path, video, tag, files).length);
  }
  assert.equal(videoIssues(path, video, html, new Set()).length,2);
});
test('both guides have lightweight local video, poster and chapter art', async () => {
  const page = await readFile(new URL('../src/pages/watch/[id].astro',import.meta.url),'utf8');
  assert.match(page,/preload="none"/);
  assert.match(page,/href=\{'#chapter-'\+i\}/);
  for (const id of ['meross-msg100','tapo-eufy-c120']) {
    for (const ext of ['.mp4','.jpg','-0.webp','-1.webp','-2.webp']) {
      const asset = await stat(new URL('../public/video/'+id+ext,import.meta.url));
      assert.ok(asset.size > 0 && asset.size < (ext === '.mp4' ? 3_000_000 : 250_000));
    }
  }
});

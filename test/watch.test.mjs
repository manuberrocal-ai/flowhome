import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile, stat } from 'node:fs/promises';
import { requiredSchemaTypes, videoIssues } from '../scripts/qa/seo-audit.mjs';

const path = '/watch/example/';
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

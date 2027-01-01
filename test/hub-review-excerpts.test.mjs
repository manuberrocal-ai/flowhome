import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parse } from 'yaml';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const cases = [
  ['aqara-hub-m2', ['Matter bridging', 'supported Zigbee', 'power', 'firmware']],
  ['switchbot-hub-2', ['Matter bridge', 'supported actions', 'sensor-equipped cable']],
  ['aeotec-smartthings-hub', ['GP-AEOHUBV3US', 'US regional', 'not Smart Home Hub 2']],
];

test('hub excerpts keep documentary scope and date only the substantive Aeotec update', () => {
  for (const [slug, expected] of cases) {
    const text = read(`src/content/reviews/${slug}-review.md`);
    const data = parse(text.match(/^---\r?\n([\s\S]*?)\r?\n---/)[1]);
    assert.match(data.description, /^Document-based /);
    for (const term of expected) assert.ok(data.description.includes(term), `${slug}: ${term}`);
    assert.equal(data.pubDate, '2026-07-15');
    assert.equal(data.updatedDate, slug==='aeotec-smartthings-hub'?'2027-01-01':'2026-09-06');
    if(slug==='aeotec-smartthings-hub'){
      for(const id of ['6000287531','6000281309','6000247809']){
        assert.ok(data.sources.some(s=>s.url.startsWith('https://aeotec.freshdesk.com/support/solutions/articles/'+id+'-')&&
          s.accessedAt===data.updatedDate&&text.split('---')[2].includes(s.url)));
      }
      assert.match(text,/908\.4 MHz Z-Wave radio/);
      assert.match(text,/GP-AEOHUBV4US.*lacks that radio/);
      assert.match(text,/Water Sensor 8.*Hub 2 cannot/);
      assert.match(text,/Replace Hub.*same SmartThings Location.*factory resets the old hub/);
    }
    assert.equal(data.humanReviewedDate, undefined);
    assert.equal(data.reviewedBy, undefined);
    assert.match(text, /not a physical evaluation/);
    assert.doesNotMatch(data.description, /hands-on|human.reviewed|tested|best|cheapest/i);
  }
});

test('review descriptions remain the single source for RSS, visible excerpt and search/social metadata', () => {
  const rss = read('src/pages/rss.xml.js');
  assert.match(rss, /reviews\.map\([\s\S]*?description: item.data.description/);
  assert.match(rss, /pubDate: item.data.pubDate, link: `\/review\/\$\{item.id\}\//);
  const review = read('src/layouts/ReviewLayout.astro');
  assert.match(review, /description=\{review.description \|\| review.title\}/);
  assert.match(review, />\{review.description\}<\/p>/);
  const base = read('src/layouts/BaseLayout.astro');
  for (const key of ['description', 'og:description', 'twitter:description']) {
    assert.ok(base.includes(`="${key}" content={description}`), key);
  }
});

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const page = readFileSync(new URL('../src/pages/index.astro', import.meta.url),'utf8');
const shelf = readFileSync(new URL('../src/components/DecisionShelf.astro', import.meta.url),'utf8');

test('discovery and comparison precede the room without splitting its recommendations from setup', () => {
  const sections = ['<FeatureStories />','<DecisionShelf />','data-room-explorer','<RoomPicks />',
    'data-studio-fold','id="buying-guides"','data-home-guide-paths','class="lamp-fold"','id="why-flowhome"','id="return-heading"'];
  let previous = -1;
  for (const section of sections) {
    const offset = page.indexOf(section);
    assert.ok(offset > previous, 'Missing or misplaced ' + section);
    previous = offset;
  }
  assert.match(page, /data-saved-paths hidden/);
  assert.match(page, /<details class="lamp-fold" id="lamp-demo">\s*<summary>/);
});

test('the six subject links use distinct catalog categories and accessible local destinations', () => {
  const subjects = [...shelf.matchAll(/\['[^']+', '([a-z0-9-]+)'\]/g)].map(m => m[1]);
  assert.equal(subjects.length,6);
  const categories = subjects.map(slug => readFileSync(new URL('../src/content/products/' + slug + '.yaml', import.meta.url),'utf8').match(/^category: (\S+)/m)?.[1]);
  assert.equal(new Set(categories).size,6);
  assert.ok(categories.every(Boolean));
  assert.match(shelf,/href=\{'\/category\/'\+product.category/);
  assert.match(shelf,/href=\{c120Path\}/);
  assert.match(shelf,/href=\{'\/product\/'\+product.slug/);
  assert.doesNotMatch(shelf,/affiliate_click|data-fh-amazon|retailer_click|https?:\/\//);
});

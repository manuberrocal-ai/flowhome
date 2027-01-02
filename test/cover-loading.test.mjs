import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = name => readFileSync(new URL('../src/' + name, import.meta.url), 'utf8');
const page = source('pages/index.astro');
const stories = source('components/FeatureStories.astro');
const layout = source('layouts/BaseLayout.astro');

test('preload and visible cover use the first ranked story and the same responsive candidates', () => {
  const order = source('lib/cover-stories.ts');
  assert.match(order, /readCoverOrder\(editorialStories\.map/);
  assert.match(order, /export const stories=editorialStories\.slice\(\)\.sort/);
  assert.match(page, /firstCover = stories\[0\]\.image/);
  assert.match(page, /getImage\(\{ src: firstCover, widths: coverWidths\(firstCover\), sizes: coverSizes/);
  assert.match(page, /preloadImage=\{cover\.src\} preloadImageSrcset=\{cover\.srcSet\.attribute\} preloadImageSizes=\{coverSizes\}/);
  assert.match(stories, /widths=\{coverWidths\(story\.image\)\} sizes=\{coverSizes\}/);
  const hint = layout.indexOf('{safePreloadImage && <link rel="preload" as="image"');
  assert.ok(hint > 0 && hint < layout.indexOf('as="font"'));
});

test('the bottom room and collapsed studio keep native lazy loading on first visit', () => {
  const studio = source('components/StudioScene.astro');
  assert.match(studio, /<img data-studio-photo=\{room\}\s+loading="lazy"/);
  assert.match(page, /data-photo="living-room"[^>]*loading="lazy"/);
  assert.match(page, /if \(!el\.hidden && \(announce \|\| location\.hash === '#explore-rooms'\)\) el\.loading = 'eager'/);
  assert.match(page, /next\.loading = 'eager';\s+try \{ await next\.decode\(\);/);
});

test('show the ranked hero immediately and load scene artwork when the shopper reaches it', () => {
  assert.match(page, /format: 'avif', quality: 47/);
  assert.match(stories, /format="avif" quality=\{47\} loading=\{i===0\?'eager':'lazy'\} decoding=\{i===0\?'sync':'async'\}/);
  assert.match(source('components/SetupStudio.astro'), /<template data-studio-scene><StudioScene \/><\/template>/);
  assert.match(source('lib/setup-studio.ts'), /data-studio-scene/);
  assert.match(page, /data-photos-ready|photosReady/);
  for (const room of ['living-room','entryway','bedroom']) {
    const img = readFileSync(new URL('../public/images/editorial/' + room + '-288.webp', import.meta.url));
    assert.equal(img.toString('ascii', 8, 12), 'WEBP');
    assert.ok(img.length < 14000);
  }
});

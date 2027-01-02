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

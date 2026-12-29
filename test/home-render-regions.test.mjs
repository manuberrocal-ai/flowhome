import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(new URL('../src/pages/index.astro', import.meta.url), 'utf8');
test('editorial sections keep useful links and product cards available without client rendering', () => {
  assert.match(source, /researchProducts\.map/);
  assert.match(source, /<ProductCard/);
  assert.match(source, /<nav aria-label="Buying guides by setup need"/);
  assert.doesNotMatch(source, /content-visibility:\s*hidden|client:only/);
});

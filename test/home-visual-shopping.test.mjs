import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
const home = await readFile(new URL('../src/pages/index.astro', import.meta.url), 'utf8');
test('editorial needs are server rendered before imagery and guide expansion', () => {
  const rendered = home.slice(home.indexOf('<BaseLayout'));
  assert.ok(rendered.indexOf('Choose what to automate') < rendered.indexOf('editorial-room'));
  assert.ok(rendered.indexOf('editorial-room') < rendered.indexOf('data-home-guide-paths'));
  assert.equal((home.match(/label: '/g) ?? []).length, 5);
  assert.ok(home.includes("href: '/plans/automate-blinds/'"));
  assert.doesNotMatch(home, /setupHeroCarousel|data-hero-slide/);
});
test('scene is labelled illustrative and its task controls never link directly to a retailer', async () => {
  const figure = home.match(/<figure[\s\S]*?<\/figure>/)[0];
  assert.match(figure, /<figcaption>Simulated room/);
  assert.doesNotMatch(figure, /<a |data-fh-amazon/);
  const rooms = JSON.parse(await readFile(new URL('../data/rooms.json', import.meta.url), 'utf8'));
  assert.equal(rooms.length, 3);
  assert.ok(rooms.every(room => room.items.length === 3));
  assert.equal(new Set(rooms.flatMap(room => room.items.map(item => item.key))).size, 9);
  assert.ok(figure.includes("aria-controls={'room-'+item.key}"));
  assert.ok(home.includes("id={'room-'+item.key}"));
  assert.match(home, /panel.inert = !active/);
  assert.match(home, /Check requirements/);
});

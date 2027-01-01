import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const home = await readFile(new URL('../src/pages/index.astro', import.meta.url), 'utf8');

test('home selects distinct lamp and research products from existing catalog entries', async () => {
  const selections = [...home.matchAll(/const (?:lampProducts|researchProducts) = \[([^\]]+)\]/g)].flatMap(m => [...m[1].matchAll(/'([^']+)'/g)].map(x => x[1]));
  assert.equal(selections.length, 5); assert.equal(new Set(selections).size, 5);
  for (const slug of selections) assert.match(await readFile(new URL(`../src/content/products/${slug}.yaml`, import.meta.url), 'utf8'), new RegExp(`^slug: ${slug}$`, 'm'));
});

test('compact mobile privacy choices retain both actions and details', async () => {
  const banner = await readFile(new URL('../src/components/ConsentBanner.astro', import.meta.url), 'utf8');
  assert.match(banner, /analyticsPrivacyCopy\(publicConfig\.analyticsEnabled\)/);
  assert.match(banner, /\{analyticsCopy\.banner\}/);
  assert.match(banner, /Essential storage/);
  assert.match(banner, /href="\/privacy\/"/);
  assert.match(banner, /grid-cols-2/);
  for (const action of ['accepted', 'rejected']) {
    assert.match(banner, new RegExp(`min-h-11[^>]*data-consent-action="${action}"`));
  }
});

test('home offers three crawlable, existing buying-guide paths by setup need', async () => {
  const section = home.match(/<section[^>]*data-home-guide-paths>[\s\S]*?<\/section>/)?.[0];
  assert.ok(section, 'setup guide section is rendered without client JavaScript');
  assert.match(section, /aria-labelledby="home-start-heading"/);
  assert.match(section, /id="home-start-heading"/);
  assert.match(section, /<nav aria-label="Buying guides by setup need"/);
  assert.equal((home.match(/data-home-guide-paths/g) ?? []).length, 1);
  assert.equal((home.match(/id="home-start-heading"/g) ?? []).length, 1);


  assert.doesNotMatch(section, /md:grid-cols-3|\border-|line-clamp|truncate/);

  const slugs = [...section.matchAll(/href="\/best\/([^/]+)\/"/g)].map((match) => match[1]);
  assert.equal(slugs.length, 3);
  assert.equal(new Set(slugs).size, 3);
  for (const slug of slugs) {
    const guide = await readFile(new URL(`../src/content/best-of/${slug}.yaml`, import.meta.url), 'utf8');
    assert.match(guide, new RegExp(`^slug: ${slug}$`, 'm'));
    assert.match(guide, /buyingConsiderations:/);
    assert.match(guide, /sources:/);
  }
  const route = await readFile(new URL('../src/pages/best/[slug].astro', import.meta.url), 'utf8');
  assert.match(route, /getCollection\('best-of'\)/);
  assert.match(route, /params: \{ slug: list.data.slug \}/);
});

test('home distinguishes research from physical testing and retains evaluation access', async () => {
  assert.match(home, /Research-based guidance, not hands-on testing\./);
  assert.match(home, /href="\/about\/#editorial-team"/);
  const about = await readFile(new URL('../src/pages/about.astro', import.meta.url), 'utf8');
  assert.match(about, /id="editorial-team"/);
  assert.match(home, /research-based reviews/);
  assert.doesNotMatch(home, /What readers check before buying|actually fits your home/);
  assert.ok(home.includes("href: '/best/best-alexa-smart-home-devices/'"));
  const card = await readFile(new URL('../src/components/ProductCard.astro', import.meta.url), 'utf8');
  assert.match(card, /getCommerceData/);
  assert.match(card, /nofollow sponsored noopener" referrerpolicy="strict-origin/);
});

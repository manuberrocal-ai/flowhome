import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';
import {categorySnippet} from '../src/lib/search-snippets.ts';
import {cardComparisons} from '../src/lib/card-compare.ts';
import { generateBreadcrumbSchema, generateItemListSchema } from '../src/lib/seo.ts';
import { getEditorialMetadata, getEvidenceLevel, EDITORIAL_TEAM } from '../src/lib/editorial.ts';
import { hubChoice, hubChoices, hubGuideSlug } from '../src/lib/hub-picker.ts';
import {rentalFit,rentalGuideSlug} from '../src/lib/rental-fit.ts';

const pages = {
  guide: await readFile(new URL('../src/pages/best/[slug].astro', import.meta.url), 'utf8'),
  category: await readFile(new URL('../src/pages/category/[slug].astro', import.meta.url), 'utf8'),
};

// Execute each real template's data preparation with isolated collection fixtures.
// Markup contracts below also ensure that the computed data reaches visible HTML and JSON-LD.
async function preparePage(kind, props, collections = {}) {
  const source = pages[kind].match(/^\uFEFF?---\r?\n([\s\S]*?)\r?\n---/)[1]
    .replace(/^import .+;\r?$/gm, '')
    .replace(/export async function getStaticPaths\(\) \{[\s\S]*?^\}/m, '');
  const script = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext } }).outputText;
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  const keys = ['Astro', 'getCollection', 'generateBreadcrumbSchema', 'generateItemListSchema', 'getEditorialMetadata', 'getEvidenceLevel', 'EDITORIAL_TEAM'];
  const values = [{ props }, async (name) => collections[name] ?? [], generateBreadcrumbSchema, generateItemListSchema, getEditorialMetadata, getEvidenceLevel, EDITORIAL_TEAM];
  if (kind === 'category') {
    keys.push('cardComparisons','categorySnippet');
    values.push(cardComparisons,categorySnippet);
  }
  if (kind === 'guide') {
    keys.push('hubChoice', 'hubGuideSlug','rentalFit','rentalGuideSlug');
    values.push(hubChoice, hubGuideSlug,rentalFit,rentalGuideSlug);
  }
  const returned = kind === 'guide'
    ? '{ canonicalURL, breadcrumbItems, breadcrumbSchema, itemListSchema, selected, editorial, evidenceLabel, publicationDate, publicationLabel }'
    : '{ canonicalURL, breadcrumbItems, breadcrumbSchema, itemListSchema, products, snippet }';
  return new AsyncFunction(...keys, `${script}\nreturn ${returned};`)(...values);
}

const product = (slug, overrides = {}) => ({ id: slug, data: { slug, name: `Product ${slug}`, category: 'smart-hub', catalogActive: true, ownerRating: 4, ownerRatingCount: 100, ...overrides } });
const guide = (overrides = {}) => ({ list: { data: { slug: 'test-guide', title: 'Test buying guide', category: 'smart-hub', productSlugs: ['beta', 'alpha'], pubDate: new Date('2026-06-28T00:00:00Z'), ...overrides } } });

test('guide breadcrumbs and ItemList preserve visible selection order and canonical destinations', async () => {
  const result = await preparePage('guide', guide(), { products: [product('alpha'), product('beta')] });
  assert.equal(result.canonicalURL, 'https://flowhome.dev/best/test-guide/');
  assert.deepEqual(result.breadcrumbSchema.itemListElement.map((item) => [item.name, item.item]), result.breadcrumbItems.map((item) => [item.name, item.url]));
  assert.deepEqual(result.breadcrumbItems.map((item) => item.href), ['/', '/best/', undefined]);
  assert.deepEqual(result.itemListSchema.itemListElement.map((item) => item.name), result.selected.map((entry) => entry.data.name));
  assert.deepEqual(result.itemListSchema.itemListElement.map((item) => item.position), [1, 2]);
});

test('hub guide and search metadata exclude retired or replaced hardware together', async () => {
  const [us, retired, replaced] = hubChoices;
  const list = guide({ slug: hubGuideSlug, productSlugs: hubChoices.map(c => c.slug) });
  const result = await preparePage('guide', list, { products: [
    product(us.slug, us),
    product(retired.slug, { ...retired, catalogActive: false }),
    product(replaced.slug, { ...replaced, model: 'Different generation' }),
  ] });
  assert.deepEqual(result.selected.map(entry => entry.data.slug), [us.slug]);
  assert.deepEqual(result.itemListSchema.itemListElement.map(entry => entry.name), ['Product ' + us.slug]);
});

test('guide sources use only recorded HTTPS references and never infer current verification', async () => {
  const result = await preparePage('guide', guide({ buyingConsiderations: [{ label: 'Source', detail: 'Recorded at https://vendor.example/product. Again https://vendor.example/product; untrusted http://vendor.example/insecure and javascript:alert(1).' }] }), { products: [product('alpha')] });
  assert.deepEqual(result.editorial.sources, [{ label: 'https://vendor.example/product', url: 'https://vendor.example/product' }]);
  assert.equal(result.editorial.author, EDITORIAL_TEAM);
  assert.equal(result.editorial.humanReviewedDate, undefined);
  assert.equal(result.evidenceLabel, 'data evaluated');
  assert.equal(result.publicationLabel, 'June 28, 2026');
  assert.equal(result.publicationDate.toISOString(), '2026-06-28T00:00:00.000Z');
});

test('guide missing sources, products, and publication date stay explicitly unverified', async () => {
  const result = await preparePage('guide', guide({ pubDate: undefined }));
  assert.deepEqual(result.editorial.sources, []);
  assert.equal(result.evidenceLabel, 'not verified');
  assert.equal(result.publicationDate, undefined);
  assert.equal(result.publicationLabel, undefined);
  assert.deepEqual(result.itemListSchema.itemListElement, []);
  const invalid = await preparePage('guide', guide({ pubDate: new Date('invalid') }));
  assert.equal(invalid.publicationDate, undefined);
});

test('structured guide references preserve documentation access dates without creating a human review', async () => {
  const reference = { label: 'Manufacturer compatibility notes', url: 'https://vendor.example/product', accessedAt: '2026-09-04' };
  const result = await preparePage('guide', guide({ sources: [reference], intro: 'Reference: https://vendor.example/product.' }));
  assert.deepEqual(result.editorial.sources, [reference]);
  assert.equal(result.editorial.humanReviewedDate, undefined);
  assert.equal(result.publicationLabel, 'June 28, 2026');
  assert.match(pages.guide, /documentation accessed \{source\.accessedAt\}/);
});

test('category structured list contains only rendered active category products', async () => {
  const result = await preparePage('category', { category: { data: { slug: 'smart-hub', name: 'Smart hubs' } } }, { products: [product('alpha'), product('beta', { ownerRating: 5 }), product('inactive', { catalogActive: false }), product('other', { category: 'smart-lock' })] });
  assert.equal(result.canonicalURL, 'https://flowhome.dev/category/smart-hub/');
  assert.match(result.snippet.title, /Matter or Zigbee/);
  assert.deepEqual(result.breadcrumbItems.map((item) => item.href), ['/', '/products/', undefined]);
  assert.deepEqual(result.breadcrumbSchema.itemListElement.map((item) => item.item), result.breadcrumbItems.map((item) => item.url));
  assert.deepEqual(result.itemListSchema.itemListElement.map((item) => item.name), ['Product alpha', 'Product beta']);
  assert.deepEqual(result.itemListSchema.itemListElement.map((item) => item.name), result.products.map((entry) => entry.data.name));
});

test('both templates render shared breadcrumb data and serialize only visible product lists', () => {
  for (const [kind, page] of Object.entries(pages)) {
    assert.match(page, /<Breadcrumbs items=\{breadcrumbItems\.map\(\(\{ name, href \}\) => \(\{ name, href \}\)\)\} \/>/);
    assert.match(page, /set:html=\{serializeJsonLd\(breadcrumbSchema\)\}/);
    assert.match(page, /canonicalURL=\{canonicalURL\}/);
    const collection = kind === 'guide' ? 'selected' : 'products';
    assert.match(page, new RegExp(`\\{${collection}\\.length > 0 && <script[^>]+set:html=\\{serializeJsonLd\\(itemListSchema\\)\\}`));
    const gridCollection = kind === 'guide' ? 'gridProducts' : 'products';
    assert.match(page, new RegExp(`${gridCollection}\\.map\\(\\(product\\) => <ProductCard product=\\{product\\}`));
  }
  assert.match(pages.guide, /href=\{editorial\.author\.profileUrl\}/);
  assert.match(pages.guide, /<time datetime=\{publicationDate\.toISOString\(\)\}>\{publicationLabel\}<\/time>/);
  assert.match(pages.guide, /Evidence basis: \{evidenceLabel\}/);
  assert.match(pages.guide, /No hands-on test or human review is recorded/);
  assert.match(pages.guide, /No source citations are recorded for this guide/);
  assert.match(pages.guide, /<EditorialCitation source=\{source\}/);
  assert.match(pages.guide, /EDITORIAL_TEAM\.methodology/);
  assert.match(pages.guide, /EDITORIAL_TEAM\.disclosure/);
});

test('the shared citation keeps documentary links and renders listing identity without a second exit', async () => {
  const citation = await readFile(new URL('../src/components/EditorialCitation.astro', import.meta.url), 'utf8');
  assert.match(citation, /citedAmazonAsin\(source\.url\)/);
  assert.match(citation, /<span data-amazon-reference=\{asin\}>\{source\.label\}/);
  assert.match(citation, /href=\{source\.url\} rel="noopener noreferrer">\{source\.label\}<\/a>/);
  for (const file of ['pages/best/[slug]', 'pages/product/[slug]', 'layouts/ReviewLayout']) {
    const template = await readFile(new URL('../src/'+file+'.astro', import.meta.url), 'utf8');
    assert.match(template, /<EditorialCitation source=\{source\}/);
    assert.doesNotMatch(template, /href=\{source\.url\}/);
  }
});

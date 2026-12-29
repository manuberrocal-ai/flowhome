import assert from 'node:assert/strict';
import test from 'node:test';
import { editorialProductSchema, generateBreadcrumbSchema, generateItemListSchema, generateProductSchema, generateReviewSchema, profileSchema } from '../src/lib/seo.ts';

const now = new Date('2026-07-26T12:00:00Z');
const fresh = '2026-07-26T11:00:00Z';
const product = (overrides = {}) => ({ name: 'Test product', slug: 'test-product', brand: 'Test', price: 50, asin: 'B012345678', affiliateUrl: 'https://www.amazon.com/dp/B012345678?tag=flowhomedev-20', priceLastChecked: fresh, priceSource: 'amazon-creators-api', ownerRating: 4.8, ownerRatingCount: 300, ...overrides });

test('retailer owner ratings never create aggregate or review ratings', () => {
  const schema = generateProductSchema(product(), now);
  assert.equal(schema.aggregateRating, undefined);
  assert.equal(generateReviewSchema({ pubDate: '2026-07-01' }, product(), now).reviewRating, undefined);
});

test('specifications use an ItemPage unless the offer is authorized, valid and current', () => {
  for (const change of [{ priceSource: 'manual' }, { price: undefined }, { priceLastChecked: '2026-05-02' }]) {
    const page = profileSchema(generateProductSchema(product(change), now));
    assert.equal(page['@type'], 'ItemPage');
    assert.equal(page.name, 'Test product');
    assert.equal(page.url, 'https://flowhome.dev/product/test-product/');
    assert.ok(page.image.url.startsWith('https://flowhome.dev/'));
    assert.doesNotMatch(JSON.stringify(page), /"Product"|"Offer"|"aggregateRating"|"reviewRating"/);
  }
  const item = profileSchema(generateProductSchema(product(), now));
  assert.equal(item['@type'], 'Product');
  assert.equal(item.offers.price, 50);
});

test('editorial notes belong to the reviewed model, without imported stars or a second Product', () => {
  const data = { productSlug: 'test-product', title: 'Sample review', pubDate: '2026-07-01', updatedDate: '2026-07-20',
    buyingNotes: { benefit: 'A useful feature.', tradeoff: 'A limitation.' } };
  const item = product({ priceSource: 'manual' });
  const result = editorialProductSchema(data, item, now);
  assert.equal(result['@type'], 'Product');
  assert.equal(result.review['@type'], 'Review');
  assert.equal(result.review.name, data.title);
  assert.equal(result.review.dateModified, data.updatedDate);
  assert.equal(result.review.reviewBody, 'A useful feature. A limitation.');
  assert.equal(result.review.positiveNotes.itemListElement[0].name, data.buyingNotes.benefit);
  assert.equal(result.review.negativeNotes.itemListElement[0].name, data.buyingNotes.tradeoff);
  assert.doesNotMatch(JSON.stringify(result), /"itemReviewed"|"Offer"|"aggregateRating"|"reviewRating"/);
  for (const change of [{ productSlug: 'other' }, { buyingNotes: undefined }, { buyingNotes: { benefit: 'same', tradeoff: 'same' } }])
    assert.throws(() => editorialProductSchema({ ...data, ...change }, item, now));
});

test('only an explicit valid editorial rating produces Review reviewRating', () => {
  const schema = generateReviewSchema({ pubDate: '2026-07-01', editorialRating: 4, editorialRatingScale: 5 }, product(), now);
  assert.deepEqual(schema.reviewRating, { '@type': 'Rating', ratingValue: 4, bestRating: '5' });
  assert.equal(schema.author.name, 'FlowHome Editorial Team');
});

test('offers require a valid fresh source and HTTPS URL; verified availability is separately conditional', () => {
  assert.equal(generateProductSchema(product({ priceSource: undefined }), now).offers, undefined);
  assert.equal(generateProductSchema(product({ priceSource: 'manual' }), now).offers, undefined);
  assert.equal(generateProductSchema(product({ priceSource: 'affiliate-feed' }), now).offers, undefined);
  assert.equal(generateProductSchema(product({ affiliateUrl: 'http://example.test/product' }), now).offers, undefined);
  assert.equal(generateProductSchema(product({ priceLastChecked: '2026-07-19T11:59:59Z' }), now).offers, undefined);
  assert.equal(generateProductSchema(product(), now).offers.availability, undefined);
  const verified = generateProductSchema(product({ availabilityStatus: 'in-stock', availabilitySource: 'amazon-creators-api', availabilityLastChecked: fresh }), now);
  assert.equal(verified.offers.availability, 'https://schema.org/InStock');
  assert.equal(verified.url, 'https://flowhome.dev/product/test-product/');
  assert.equal(verified['@context'], 'https://schema.org');
  assert.equal(generateReviewSchema({ pubDate: '2026-07-01' }, product(), now).itemReviewed['@context'], undefined);
});

test('comparison schemas expose ItemList and breadcrumbs', () => {
  assert.equal(generateItemListSchema([product({ slug: 'test' })], 'https://flowhome.dev/compare/test/')['@type'], 'ItemList');
  assert.equal(generateBreadcrumbSchema([{ name: 'Home', url: 'https://flowhome.dev/' }])['@type'], 'BreadcrumbList');
});

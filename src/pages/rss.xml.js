import rss from '@astrojs/rss';
import { getCollection } from 'astro:content';
import { feedGuides } from '../lib/feed-guides.js';

export async function GET(context) {
  // Feed readers retain entries past their expiry. Keep retailer offers on /deals/.
  const [reviews, guides] = await Promise.all([
    getCollection('reviews'),
    getCollection('best-of'),
  ]);
  const items = [
    ...feedGuides,
    ...reviews.map((item) => ({
      type: 'review', title: item.data.title, description: item.data.description,
      pubDate: item.data.pubDate, link: `/review/${item.id}/`,
    })),
    ...guides.map((item) => ({
      type: 'best-of', title: item.data.title, description: item.data.description,
      pubDate: item.data.pubDate, link: `/best/${item.data.slug}/`,
    })),
  ].sort((a, b) => b.pubDate.valueOf() - a.pubDate.valueOf() || a.type.localeCompare(b.type) || a.link.localeCompare(b.link));
  return rss({
    title: 'FlowHome Smart Home Reviews',
    description: 'Smart home reviews, comparisons, and buying guides.',
    site: context.site,
    customData:
      `<language>en-us</language>` +
      `<atom:link xmlns:atom="http://www.w3.org/2005/Atom" rel="hub" href="https://pubsubhubbub.appspot.com/" />` +
      `<atom:link xmlns:atom="http://www.w3.org/2005/Atom" rel="self" href="https://flowhome.dev/rss.xml" />`,
    items,
  });
}

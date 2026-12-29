import { readFile } from 'node:fs/promises';
import { readDeals, readProducts, root } from '../lib/content-utils.mjs';
import { reviewDeals, summarizeDeals } from '../lib/catalog-care.mjs';
import { publicCatalog } from '../lib/commerce-cycle-core.mjs';
import { loadCommerceConfig } from '../lib/commerce-config.mjs';
import { writeLocal } from '../lib/commerce-atomic.mjs';

const now = new Date();
let views=[];
try {
  const state=JSON.parse(await readFile('reports/commerce/state.json','utf8'));
  views=publicCatalog(state,await loadCommerceConfig(root),now).products;
} catch (error) { if (error.code!=='ENOENT') throw error; }
const report=summarizeDeals(reviewDeals(readDeals(),readProducts(),now),views,now);
await writeLocal('data/deal-report.json',report);
console.log(`Verified promotions: ${report.active}. Expiring in 3 days: ${report.expiring.length}. Archived: ${report.archived}. Needs review: ${report.review}.`);

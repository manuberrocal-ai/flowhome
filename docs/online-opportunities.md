# Online US opportunity shortlist

The production catalog loads a small data file. A daily refresh does not rebuild the site or change any product page. The Windows task has no publishing role.

## Deployment

1. Merge the reviewed website and Trends Monitor workflow on main. Before activation, confirm that the existing production deployment is recoverable. Leave the older US_OFFERS_ENABLED and the Cloudflare KV writer disabled.
2. Set FLOWHOME_SCOUT_ENABLED and FLOWHOME_ONLINE to true in this repository and run Trends Monitor from main. It also runs at 13:07 UTC daily. A late or missed run does not extend validity. The workflow can be paused with FLOWHOME_DAILY_KILL_SWITCH=true.
3. Verify the generated [snapshot](https://raw.githubusercontent.com/manuberrocal-ai/flowhome/catalog-data/us.json) before setting PUBLIC_US_PICKS_ENABLED=true for a protected release. Validate the built products page and privacy notice. No search notification is required.
4. If publication fails, disable both job flags and the build flag. Restore the prior verified Pages deployment if it changed. An empty successful batch retracts all entries. On an upstream failure the existing batch expires within 24 hours. A running job should be canceled separately before rollback.

The first job reads the approved feeds in an isolated checkout. It never uploads its private reports. Optional Search Console reads require separate authorization and a dedicated, read-only Google identity. FLOWHOME_SEARCH_ENABLED is off by default. No Windows files or passwords are needed. The second job runs only on the original repository's main branch and receives the small public projection. Only that job has contents write permission. It creates a separate parentless catalog-data branch on first use, then updates us.json with fast-forward writes only. It refuses other files or a moved source revision. GitHub job permissions are not path-scoped. Main remains protected.

## Publication contract

Public output contains version, asOf and up to three items with a slug and an expiry. A newly eligible profile may also include its ASIN, brand and model. The site creates the link locally with its existing Amazon helper. It sends neither cookies, referral URLs, search terms nor analytics to the data endpoint. The privacy notice covers normal network metadata. CSP permits the exact file path.

Certification matches, search spikes, unverified return estimates and editorial explorations cannot appear on their own. A matched Amazon settlement requires at least 30 attributed clicks, an order and the configured return floors. A trial uses the actual Amazon US seller record, USD price, fresh stock and a verified commission of at least USD 1. Demand must reach at least three qualifying or search clicks, 100 US impressions, 30 product views or an order in a current approved period. A proven product requires positive settled performance. No public price or stock claim is made.

The commercial source must have prior authorization in the cycle configuration with kind merchant-json, program amazon-us, rights evidence, permitted hosts, expiry, offer and commission scopes. Its approvedProducts record maps the exact Amazon US store, approved provider URL, sourceId and SKU equal to the ASIN. Amazon itself is never scraped. Authorization for one retailer cannot establish another retailer's price, stock or commission. New profiles can enter the shortlist automatically before they have static pages. Unknown identities stay in research until the commercial match is authorized. SwitchBot and CJ retain their own existing permissions. No new program access is granted by this release.

Run node --test test/us-scout.test.mjs test/online-catalog.test.mjs for isolated cases. For an online read-only dry run use node scripts/discovery/cloud-run.mjs in a fresh checkout. The publisher runs separately with the scoped workflow token and explicit activation.

## V24 · Optional Amazon US trials

The default daily run keeps the existing publication path. An empty result is valid. Research counts, profiles ready for quotes and eligible picks are logged separately. A search spike alone cannot trigger this trial.

The new path is off unless explicitly enabled. It uses existing editorial ASINs only. Demand comes from a completed US Search Console window with at least 100 impressions or three clicks. Excluded models, stale evidence, unmatched identities, conflicting quotes and rows with performance data do not enter this trial. The private read-only job checks the exact ASIN, new condition, USD price, stock and a verified per-ASIN rate. Allow at least one dollar of estimated gross commission per unit. Sort by that estimate only within the trial group, after existing picks. An estimate never counts as income. The public projection contains only a slug and expiry for these trials.

Before activation verify Search Console read access, affiliate eligibility, data rights and the restricted main-only environment flowhome-commercial. Configure the existing Amazon US reader and audited AMAZON_US_VERIFIED_RULES there. Alongside the verified ASIN rule, its evidence and validity window, require the exact editorial slug and an explicit allowCatalogSelection boolean set to true. The separate read-only commercial status check grants no selection rights. Never commit provider agreements or credentials. Test a manual run with publishing off before enabling a write. FLOWHOME_SEARCH_ENABLED and FLOWHOME_READ_AMAZON must be true before enabling FLOWHOME_AMAZON_PICKS. Missing access or API failure stops that publishing path and existing records expire. No CJ or Impact rate can be applied to an Amazon destination.

For rollback disable FLOWHOME_AMAZON_PICKS. The next successful normal run replaces the entire file. To stop both paths use FLOWHOME_DAILY_KILL_SWITCH and cancel active runs. Prices and availability never appear in the public JSON. Local validation uses node --test test/v24-commerce.test.mjs with synthetic responses.

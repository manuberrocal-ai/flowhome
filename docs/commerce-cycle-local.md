# Local discovery and commerce cycle

This implementation runs in the isolated December 16 worktree. It does not deploy, publish, scrape Amazon or enable analytics. The live site is unchanged. The local daily task and optional watcher share a single execution lock.

## Room coverage and the private worklist

The home explorer and product return links share `data/rooms.json`. Each choice has a unique task key, an existing US model slug, a guide, setup advice and two coordinate pairs in percent. Keep the marker away from the object, with the small end of its line on the object. Check all three scenes at 320, 390, 768 and 1440 px. The public page accepts a known `#explore-` task key. It never reads the private worklist.

The existing daily job now writes `watch` in the private report and includes its priorities in `reports/commerce/mantenimiento.html`. A gap counts once per observed day in Buenos Aires, even after retries. Rebuilding with `node scripts/commerce-cycle.mjs --offline --force` reuses the last network timestamp. It cannot manufacture a new observation day. Entries without a usable US source after two observed days get a review prompt. Regional evidence, a price alone and source failures do not establish US availability. A transition to unavailable requires a fresh negative observation. A recovery with an intervening unknown is not proof of a restock.

The history is one aggregate status per current slug, with no prices or buyer data. No order, affiliate destination, merchandising rights or stock claims change on the public pages. Check the linked source and validity period before acting. Revert the room components, page and style edits together with their room registry to restore the previous storefront. The earlier cycle ignores the extra private history field.

## Daily selection as of 2026-12-16

Open `reports/commerce/mercado.html` for the private report and `reports/commerce/mercado.csv` for a spreadsheet import. Reload the report after each run. Both files are replaced on the next evaluation. The board displays the last observation time in Argentina, marks snapshots older than 24 hours and remains outside the public build. It makes no external requests when opened. Direct manufacturer links and program pages require user navigation.

Windows task `FlowHome - Daily US catalog` checks once per day at 10:07 Argentina time and on user login, with limited rights. It requires this same worktree, Node executable and interactive user session. The scheduled check runs once and exits. When a previous run has covered the slot, the check exits without further downloads. Local changes also cause a refresh. A logged-out or powered-off computer cannot fetch data. Login checks catch up on missed slots. Check both the scheduler result and the age and incident count of the actual report.

Run `./scripts/commerce-schedule.ps1 -Operation Status` in PowerShell. Use `-Operation Remove` to unregister just this task and `npm run commerce:stop` to stop the independent watcher. Use `-Operation Install` to create the task again. Remove and reinstall after changing the configured time. Neither operation installs software. To roll back, stop both before restoring the previous cycle and watcher scripts. Keep newer observations separate, and never promote expired inputs. A lock left after an abrupt shutdown requires verifying the saved PID, task and start time before recovering it. The system never deletes another process's active lock.

### Catalog maintenance

Open `reports/commerce/mantenimiento.html` for the private product and promotion review. Reload it after a run. The scheduled task updates this page, `reports/commerce/report.json` and `reports/commerce/deal-report.json` under the existing lock. `npm run commerce:status` rechecks expiry at read time. `npm run deals:detect` creates a separate, dated compatibility snapshot in `data/deal-report.json` on demand.

On December 16, 2026 the 28 product records kept their ASINs, URLs, editorial content and original source dates. Old prices, comparison prices, discounts, owner ratings and counts were removed. A missing value stays unknown. All five campaigns ending July 15, 2026 were marked archived and removed from featured slots. They remain in the source for identity checks. RSS carries durable review and guide URLs only. The SEO audit checks those destinations against the build.

The daily cycle checks both YAML collections, including nested files, for changes and re-evaluates time boundaries on the next invocation. It never rewrites editorial files. Future unsupported commercial fields are withheld and appear in the review report. An expired or invalid campaign cannot be promoted. Calendar dates use 00:00 UTC with an exclusive end. Use timestamps with explicit offsets for local times. Only current, authorized retailer offers with explicit promotion scope and an in-stock listing count as active. The public catalog checks expiry per request and the connected page drops expired offers during use.

The seven initial manufacturer matches cover two SwitchBot products, Wyze, Aqara, August, Yale and the [Levoit Core 300S](https://levoit.com/products/core-300s-p-smart-air-purifier). The Levoit US product specification identifies model Core 300S under the commercial name Core 300S-P. Keep these observations private and separate from Amazon. Price or stock changes require two comparable checks for the same seller, handle, variant ID, SKU and package. A missing reading cannot establish a stock change. New mappings require a reviewed exact variant in `data/commerce-market.json`.

Amazon identity lookup defaults to off. The local task requires approved US credentials, `AMAZON_DISCOVERY_APPROVED=true` and `AMAZON_CATALOG_CHECK_ENABLED=true` in its process environment. Keep secrets out of project files. The second switch enables only the existing GetItems client for eligible ASINs, up to ten per batch. The report stores the number of logical batches, check time and identity outcomes. It discards prices, ratings, stock, titles and response bodies. A returned ASIN cannot establish sales eligibility. `--offline` never sends requests. Disable the second switch and re-evaluate to discard prior results.

To recover an earlier version, suspend the local task and watcher, preserve the current private reports, and restore the previous scripts, schema, consumers and data together in a separate checkout. Reapply expiry and RSS checks before any release. Never restore an old observation as a new offer. Run the offline cycle and validation suite before re-enabling the task.

### Additional sources for the 21 remaining records

The December 17, 2026 local update adds `data/catalog-sources.json` and `scripts/lib/catalog-sources.mjs`. These checks share the existing schedule, network gate and daily lock. No extra accounts, environment variables or external subscriptions are required. The registry pins the editorial slug, model, brand and ASIN. Every destination is on an allowlisted HTTPS host. One editorial product may have independent observations from multiple retailers.

Use `npm run commerce:status` to read current counts. The private board `reports/commerce/mantenimiento.html` shows each seller, package, source, checked time and expiry. The main board links to it. The original market count covers the curated storefront sample. The maintenance summary counts unique editorial products and is the authority for coverage. Do not add these two counts.

| Maintenance field | Meaning |
| --- | --- |
| `usCoverage` | Products with a current USD price and explicit availability at one or more US sellers, including sold-out items |
| `usAvailable` | Subset with stock at one or more of those sellers. Staples reports delivery only |
| `regionalOnly` | US variants observed in a different storefront region, excluded from US coverage |
| `priceOnly` | US model list price without verified variant stock |
| `missing` | No usable price. The notes and monitor outcomes describe the next identity or evidence check |
| `leads` | Candidate matches requiring review of model, package and seller before adding a binding |

The individual [Ring thermostat](https://shop.ring.com/products/amazon-smart-thermostat) variant uses the same identifier as the editorial record. The Ring store supplies the offer. Amazon prices, sales eligibility and the account's API permissions remain unknown. The four retailer families include Staples, Abt, Central Distributor and PCNation. For example, [Central Distributor](https://centraldistributor.com/tp-link/tp-link-tapo-indoor-outdoor-home-security-wi-fi-camera-tapo-c120) and [PCNation](https://www.pcnation.com/tp-link-systems-inc-tapo-c120-ju0007) can report different available stock for the Tapo C120. The Eufy C120 is a different camera.

The collector checks a site's robots policy before reading the specified product page. Each price response must be recent. An explicit cache lifetime for the policy only can extend its allowed age up to one day. Price data still has a one-hour HTTP age limit at collection. A structured offer needs the reviewed identity, canonical URL, currency, visible amount and explicit availability. Variant endpoints use exact identifiers. A localized price never fills a US price gap. A missing or inconsistent reading removes that source from the current report. Observations expire after at most 24 hours or sooner if the seller states an earlier deadline. For [Google Store](https://store.google.com/us/product/nest_hub_2nd_gen?hl=en-US) two visible base prices must agree. A purchase button cannot establish inventory.

Some records have no suitable sales feed. For Ring doorbell, Aqara M2, Arlo HD, Eufy and Roborock Q5+, daily checks look for selected model paths in the manufacturer's public US index. These checks cannot prove stock or discontinuation. Govee requires the exact H617C1D1 variant. Schlage is monitored for the Century 622 finish. Index results never generate requests to arbitrary product links or additions to the public catalog.

These inputs are private research. The collector does not import them into commercial offers, calculate commissions from them or grant display rights. Avoid treating a successful read as authorization for public reuse. Review the relevant merchant feed, terms and exact destination separately.

Run `npm run commerce:cycle -- --offline --force` to re-evaluate current data without network access. With the task stopped, remove the optional registry from the worktree to disable these additional checks and run the offline cycle to clear the snapshot. Restore the reviewed registry and re-run the regular cycle to resume. There is no database migration.

### Private storefront research

`data/commerce-market.json` tracks 26 exact store variants across six brands. Three curated collections add the first advertised variant per listing, up to twelve listings per collection. Some overlap. Registered hosts are fixed in `scripts/lib/commerce-market.mjs`. Scope is limited to public US product information. The collector checks robots directives, origin, canonical page, market and USD currency, and rejects redirects, stale HTTP responses and unexpected data. It compares the storefront [product endpoint](https://shopify.dev/docs/api/ajax/reference/product) in cents with decimal collection prices. It checks every SwitchBot candidate against the product endpoint including sold-out packages. The other stores receive the same direct check before shortlisting. A failure removes the affected candidate. The current snapshot stores no customer details, tokens, store HTML, images or order history.

The current signals are [SwitchBot](https://us.switch-bot.com/collections/best-selling), [Wyze](https://www.wyze.com/collections/best-sellers), [Levoit](https://levoit.com/collections/best-seller) and US Trends. Seller placement is a signal only. No sales rank or unit counts are inferred. One sample per UTC day is kept for 14 days without prices. After excluding stock, category and commission failures, at most two leads per brand are retained. The first slot goes to an existing family when eligible. Selection considers exact search spikes, list presence across days and potential gross commission. The [SwitchBot CJ application](https://public.cj.com/signup/publisher?advertiserId=5661292) displayed 6% on 2026-12-16. This manually verified scenario expires after 30 days. Do not fall back to a higher recruiting tier. [Wyze](https://www.wyze.com/pages/wyze-insiders) and [Levoit](https://levoit.com/pages/affiliates) ceilings are rechecked on each network cycle. The research board cannot grant rights or establish actual earnings.

### SwitchBot US via CJ

Open [the local activation and verification notes](switchbot-v7.md) for the private monitor, matching rules, serving process and rollback. The daily reader writes `reports/commerce/switchbot.html`. The V8 private catalog checks 21 US variants across 20 product pages. Hub 2 and Blind Tilt have existing editorial pages. The [Windows client](cj-windows.md) checks the relationship and the deep-link permission separately from the historical product feed. Its local offers stay outside the public projection below.

The verified publisher CID and FLOWHOME website PID are read from the ignored file `reports/commerce/switchbot-cj.local.json`. It accepts only `publisherCompanyId` and `websiteId` as distinct numeric strings. Sensitive data, tokens and account status do not belong in this file. Missing files fall back to the versioned fields. Conflicting values are rejected. Check the two configured flags with `npm run commerce:status`. They only indicate that the IDs are present. No local setting can approve an application.

#### Private storefront preview

Use `npm run build -- --outDir .tmp/switchbot-v7` and then `npm run commerce:preview -- 4355 .tmp/switchbot-v7 --switchbot-preview` in the local checkout. Open `http://127.0.0.1:4355/products/?q=SwitchBot`. Omit the preview flag for the normal site. Stop the temporary server with Ctrl+C. The flag is intended only for the operator's private review. Never publish the private preview, runtime directory or local configuration.

The optional loopback response adds a separate `switchBotPreview` list while CJ is disabled. Only the exact templates and tracked variants matching the latest registry and the current catalog identity are eligible. Each private check includes package, observation, expiry and availability. In-stock items also include the direct US store price in USD and the original variant link. Sold-out items have neither a price nor a link. The browser refreshes every minute and removes expired observations within a second on an active page. Private checks never enter the commercial products array, the quiz, ranking, filters or affiliate analytics. The approved feed supersedes this preview. For rollback, omit the flag and remove the local binding if it is no longer required.

#### Activating the approved feed

The adapter is **disabled**. A publisher application and approval by SwitchBot are separate steps. After both, confirm the actual contract, rights to display and cache prices, feed access and permitted countries. The [Product Feed reference](https://developers.cj.com/graphql/reference/Product%20Feed) defines the fields. Never put keys, agreement text or personal information in Git. Inject a private token as `FLOWHOME_CJ_TOKEN` only into the daily reader. `FLOWHOME_CJ_SWITCHBOT_READ_APPROVED=true` requires explicit permission. The public preview has no need for either value.

1. Configure `switchBotCJ` in `data/commerce-cycle.json`. Confirm advertiser 5661292 and use the existing local publisher and property binding. Include only confirmed CJ click hosts, an internal evidence reference and UTC expiry. Enable for a private test with `approved` empty and `deliveryEnabled` false. Rebuild and reload reader and local preview from this revision.
2. Inspect `reports/commerce/report.json` → `switchBotCJ` for status, counts and candidate product IDs. The adapter requests joined products in USD, reads at most 1,000 via pagination, never follows a tracking link and discards partial feeds. Compare the actual response format to the parser before activating. Missing variants, non-US data, unsupported click parameters, uncertain sale windows or update dates over 24 hours old are withheld. Some valid offers may be lost until the format is verified.
3. Confirm exact product, package, destination, attribution, category and model. Match each template to its `tracked` entry in `data/commerce-market.json`. Add one approval per SKU with `slug`, CJ `productId` or a reviewed GTIN rule, `editorialEvidence`, `editorialConfidence` (0 to 1), `editorialCostUSD`, `role` (primary or accessory) and `validUntil` (UTC). No model has been granted approval in the checked-in configuration. The reader checks catalog identity, US store stock and price independently on every network run. Unapproved models remain private candidates.
4. For ranking, record the confirmed decimal `commissionRate`, a clean `commissionSource` contract URL under members.cj.com without query parameters, and `commissionValidUntil`. Keep them null for unresolved or variable terms. Use a separate authorized performance source for measured SKU returns, clicks, costs and commissions. Feed inclusion alone never qualifies a product for the homepage.
5. Run `node scripts/commerce-cycle.mjs --force` with approved access, check `--status` and `/__local/catalog`, then verify every visible destination in a local browser without generating clicks. If a scheduled run fails, the cycle withholds the feed. For rollback, set `enabled` to false, remove both runtime variables and run `node scripts/commerce-cycle.mjs --offline --force`. The reader and preview then omit all CJ offers. Revoke any disused credentials in CJ with account owner approval.

### Promotion to an approved retailer

After approval, the existing registered feed or inbox is preferred. For direct storefront use with explicit reuse rights, register a commercial source of kind `storefront-us` with the existing source fields plus `storeId` matching the market registry and `store` matching the product map key. The approved product store entry additionally needs `sourceId`, exact `handle`, numeric `variantId`, exact `sku`, approved tracked `url` and, for ranking, contractual `commissionRate`, `commissionSource` and `commissionValidUntil`. List the permitted retailer and attribution hosts explicitly. Recheck program conditions, current terms and the destination with the owner before enabling. Private source information cannot grant its own rights. Unconfirmed inventory, mismatched variants and expired authorization cannot generate offers. Rebuild and restart the local preview from this version before validating the first real partner.

Amazon is separate. [Creators API requirements](https://affiliate-program.amazon.com/creatorsapi/docs/) and [program policies](https://affiliate-program.amazon.com/help/operating/policies) apply to Amazon data. Never attach a manufacturer's price to an Amazon link or a different package.

## Run and stop

From the project directory:

```powershell
npm run commerce:cycle
npm run commerce:watch
npm run commerce:status
npm run commerce:stop
npm run commerce:preview -- 4354
```

Run the preview only if port 4354 is free. Use `npm run commerce:status` to check the owner PID, heartbeat, last network attempt, next scheduled check in UTC, source counts, current listings and active promotions. A running watcher with `not_due` has checked for updates and has nothing new to process. A missing heartbeat or a stopped process requires a new `npm run commerce:watch` from this directory. A second watcher exits with `already_running`.

The watcher checks local catalog and inbox changes every minute. A new local file triggers evaluation without fetching all external sources or moving the daily network deadline. At 24 hours the configured wall clock applies (10:07 Buenos Aires by default). Other intervals use elapsed hours. A missed run is recovered at the next check. `--force` requests an immediate run. `--offline` works with existing local evidence and preserves the network clock. Source outcomes on an offline run are from the last network attempt. The shared daily lock still prevents concurrent writes. The daily kill switch prevents execution.

Stop a foreground watcher with Ctrl+C or run `npm run commerce:stop` from this project. The stop file names the exact watcher instance. Pending work can finish before shutdown. The watcher uses a worktree-specific local pipe on Windows and one local heartbeat under `reports/commerce/`. It checks the inbox every minute for this session only. The Windows task persists after reboot independently of the watcher.

The preview binds to `127.0.0.1`, serves only `dist`, and projects current public data at `/__local/catalog`. Its client refreshes at most once per minute, checks expiry locally each second and rechecks after tab restoration. Do not expose this development server publicly.

## Real source coverage

| Source | What it supplies | What it cannot prove |
| --- | --- | --- |
| [Google Trends US RSS](https://trends.google.com/trending/rss?geo=US) | Current US search spikes and approximate traffic buckets | Model-specific demand, conversion or sales |
| [Aqara US news RSS](https://www.aqara.com/us/feed/) | Manufacturer announcements and candidate names | Independent popularity, exact retail package, prices or affiliation rights |
| [ENERGY STAR thermostats](https://data.energystar.gov/resource/7p2p-wkbf.json?$limit=100) | US certification records with brand/model identifiers | Retail SKU, demand, stock, commission or permission to republish commerce data |

The first real run returned 10, 10 and 99 records respectively. These are 119 discovery records, not 119 verified products. ENERGY STAR collection is limited to the configured first 100 records, not a complete market census. Family identifiers remain review candidates. News ages and feed observation ages are checked; certification dates are not interpreted as current popularity.

RSS and certification ingestion works now without credentials. No authorized merchant feed is configured, and Creators API access has not been verified. The 28 historical Amazon prices do not enter the public projection. Existing affiliate destinations remain available for the visitor to check the exact model and price.

## Authorized merchant input

There are two implemented paths: registered HTTPS `merchant-json` feeds fetched by the cycle, and local JSON files placed in `reports/commerce/inbox/`. Use filenames containing letters, digits, underscores or hyphens. A merchant adapter must supply the normalized envelope below; a provider must not claim its own permission or editorial approval in the payload.

Register each actual permitted source in `data/commerce-cycle.json`, `commercialSources`, with:

- `id`, `hosts` (exact approved hostnames), `scopes` (any of `offers`, `commission`, `performance`, `demand`, `promotions`), `rightsEvidence`, and UTC `validUntil`.
- For automated HTTP ingestion: `kind: "merchant-json"` and an approved HTTPS `url`. Redirects, private IP destinations, Amazon endpoints, embedded credentials, oversized responses and invalid payloads are rejected. No secret-bearing URLs or private keys belong here.

Register an editorially reviewed model in `approvedProducts`: `slug`, `brand`, exact `model`, `name`, `market: "US"`, `role: "primary"` or `"accessory"`, useful `purpose`, concrete `conditions`, `editorialEvidence`, `editorialConfidence` from 0–1, `validUntil`, optional separately reviewed `editorialCostUSD`, and `stores` mapping each store to its exact `sku` and HTTPS `url`. Duplicate model keys, slugs and retailer SKU mappings fail closed. An existing catalog slug must agree with the catalog's brand/model. A new valid model can appear as a short retailer listing without inventing a long-form review or product photo.

Envelope shape:

```json
{"schemaVersion":1,"sourceId":"registered-provider","offers":[],"performance":[],"demand":[]}
```

Every row requires `market: "US"`, `brand`, exact `model`, `store`, `sku`, and an approved `sourceUrl`.

| Row | Required additional fields |
| --- | --- |
| Offer | Positive numeric `price`, `currency: "USD"`, `availability: "in-stock"` or `"out-of-stock"`, exact `url`, UTC `observedAt`, UTC `validUntil` |
| Optional commission evidence | `commissionRate` as a fraction, approved `commissionSource`, UTC `commissionValidUntil`; a percentage inferred from a product category is insufficient |
| Performance | `periodId`, UTC `periodStart`/`periodEnd`, `attribution: "product-store"`, integer `clicks`, `purchases` and `returns` (or null), `earnedCommissionUSD` and `costsUSD` (or null) |
| Demand | `periodId`, UTC period boundaries, a consistent `metric`, numeric nonnegative `value` |

Missing values are null, never invented zeros. Store totals cannot be allocated to individual products. Comparable periods must have the same duration, source and metric and must not overlap. Identical imports are idempotent; conflicting evidence for the same identity and time is rejected. For corrected records, preserve their source's version/observation dates rather than fabricating a timestamp.

The current integration test contains explicitly synthetic examples and runs in temporary isolated directories. The visual fixture is outside the project in the task's `work` directory. Neither is an input for the actual catalog.

## Selection rules and their units

Proposed configurable thresholds, not measured business performance:

- Minimum gross commission: **US$1 per qualifying order**.
- Minimum expected net contribution: **US$1 per 100 qualified clicks**, after known returns, acquisition cost and allocated editorial cost.
- At least **30 observed product/store clicks** before using a conversion estimate. This is a provisional operational floor, not proof of statistical reliability.
- Editorial confidence at least **0.70 on a 0–1 review scale**.
- Offers expire after the earliest source permission, editorial approval, explicit expiry or **24 hours** after observation. Commission terms have their own expiry.

`gross = price × current commission rate`

`net per 100 clicks = 100 × (gross × (1 − return rate) × purchase probability − cost per click − editorial cost / expected clicks)`

Only three commercial slots are available. The score uses the lower of estimated and settled net per 100 clicks, multiplied by attributable daily clicks divided by 100, editorial confidence, and a demand multiplier from 0.8 to 1.2. Terms and authorization must be current. At least one retained order and both estimates are required. Contiguous daily performance rows may be combined over at most 30 days. A single multi-day report remains a single period. Reports ending over 14 days ago cannot qualify. No overlapping periods are summed. Demand growth needs consecutive equal windows of the same metric, product, SKU, store and source. Supported metrics are `US-search-clicks`, `US-search-impressions`, `product-views`, `qualified-clicks` and `product-orders`. Missing comparable growth leaves the multiplier at one. Retained orders per day break ties. The lowest authorized current offer is selected before the profitability check. Accessories stay complements. For privacy the public view carries neither private observations nor income data.

This score is a planning estimate, not realized profit. Earned commission is retained as observed evidence; historical store totals or small samples are not converted into an earnings claim. Returns and cost uncertainty remain visible in the private report.

## Website behavior

Home shows eligible featured models immediately after the needs hero, ahead of static research. It removes duplicate static research cards when a model is featured. With no eligible models, the empty commercial section stays hidden, leaving useful guide paths. Lighting has no permanently preferred placement; its comparison remains available as a complement.

Catalog integrates newly approved models into the same results grid, text search, category/setup filters, counter, empty state and reset controls as the existing profiles. `brand`, `model` and an optional reviewed `category` are public search fields. Optional `installation` is projected only for an allowed assessment accompanied by `installationEvidence`; otherwise the listing states that setup effort is not yet verified and does not match a specific setup filter. Unknown categories do not create links to nonexistent category guides.

Models with a valid reviewed offer can appear without conversion history. They stay ordinary listings, sorted alphabetically with other non-featured entries. Only eligible featured products receive priority; low-dollar commissions do not receive a preferential position. Duplicate slugs are not inserted twice. Expired or withdrawn automatic entries and their retailer links are removed, with filters and totals updated in the same operation. Historical research profiles remain accessible without a stale price.

The API emits only an allowlist of public product, offer, source and practical-use fields. Commission, profitability, attribution, private performance and queue reasons never reach the browser. The existing consent-controlled analytics are preserved and disabled in this local configuration. This cycle does not turn them on. New merchant CTAs do not send independent tracking events.

Only use `promotion: true` on an offer if the approved provider explicitly identifies a promotion and the source has the separate `promotions` scope. Use the earliest applicable end time. Report `earnedCommissionUSD` as the commission settled after returns. Use null if unavailable or the provider reports gross commission only. Keep campaign costs separate from editorial allocation. An observed contribution below the configured threshold disqualifies a featured slot even if the estimate looks profitable. An observed sample below the configured minimum cannot qualify via assumptions.

The local report separates `catalogReview` (ASIN and destination checks, old metadata, package review) from `research` (deduplicated certification candidates with no inferred retail identity or popularity). The latter excludes ambiguous families and known models. No entry in either list authorizes a price or a product recommendation. Confirm the source permission, model, SKU, store URL, country and exact package before approval.

No current price means no fabricated price or percentage discount. Discount derivation is intentionally absent from this new feed contract until a provider supplies an authorized reference-price basis. Existing validated promotion logic remains in place.

## Reports, recovery and launch limits

Private runtime state, import receipts, source outcomes, queued candidates and selection explanations live in `reports/commerce/` (gitignored, never served). Reports are written atomically. Failed sources retain prior evidence only until its original expiry. Corrupt local state fails closed rather than overwriting it; oversized or invalid feeds do not become offers.

The previous implementation is preserved at local commit `eb7125c` and the sibling `commercial-v1` static preview. The older `baseline` is also intact. Stop the project processes before changing branches. Do not reset or overwrite the original unrelated checkout.

Before a public launch, the missing work is real merchant entitlement and feed configuration, editorial review of exact models, permissioned product/store performance, a production delivery/scheduling design, and a separate requested deployment review. Local success is not evidence of Amazon account acceptance, Creators API entitlement or future sales.

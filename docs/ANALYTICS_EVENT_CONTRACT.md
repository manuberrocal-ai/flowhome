# FlowHome Analytics Event Contract

## Consent and provider boundary

FlowHome uses **Basic Consent Mode**. Until a visitor explicitly chooses `accepted`, it loads no optional GTM/Clarity script, creates no analytics session or attribution identifier, and dispatches no measurement event. `rejected` and `unset` are equally non-measuring states. Revocation first sets Google's `ga-disable-<PUBLIC_GA4_ID>` flag, then removes session attribution/ID and optional script state, and reloads once when an optional runtime had loaded. Reacceptance during a pending reload cannot reactivate that runtime or recreate attribution. Cookieless pings are not implemented; revocation does not issue a consent update that could itself transmit a denied-state ping. Provider cookies and already-dispatched requests require separate verification; this is not a claim that prior network requests can be recalled.

The build projects analytics only when `PUBLIC_APP_ENV=production`, `PUBLIC_ANALYTICS_ENABLED=true`, a valid reviewed `PUBLIC_GTM_ID`, and a matching `PUBLIC_GA4_ID` are configured; local/staging builds reject enabled analytics. The runtime additionally requires accepted consent. ID format validation cannot prove destination ownership or protect additional destinations silently added to GTM. In-page events use best-effort `dataLayer.push`; outbound CTA events defer the push so navigation does not wait for the provider. Queue success proves only local enqueue, not provider receipt. A local `dataLayer` array is the supported memory/mock boundary for tests. GTM/GA4 mapping, provider configuration and actual receipt require external verification; revenue and conversion cannot be inferred from events.

After acceptance, before `gtm.js`, the runtime queues Google's arguments-object `consent default` command (`analytics_storage=granted`; `ad_storage`, `ad_user_data`, `ad_personalization=denied`) and a sanitized context. GTM must explicitly map `page_location`, `page_referrer`, `page_title` and set `send_page_view=false`, `allow_google_signals=false`, `allow_ad_personalization_signals=false` in the Google tag. A dataLayer object alone does not override Google's automatic collection. Disable/review enhanced measurement separately, including history-based page views and outbound links. The runtime enqueues one explicit `page_view` per initialized document, after GTM startup; do not also enable automatic page views. No global debug setting is emitted.

## Taxonomy

| Event | Allowlisted event-specific fields |
| --- | --- |
| `page_view` | `page_type` |
| `guide_play`, `guide_end` | `page_type` only. First actual playback and first natural ended event per document with consent. Seeking to the last chapter can trigger an end without full viewing. |
| `device_select` | `page_type`, `product_slug`, `cta_position` |
| `setup_start`, `search_empty`, `quiz_expand` | `page_type` |
| `quiz_no_match` | `page_type`, `result_count` |
| `setup_task_select`, `setup_no_fit`, `setup_models_saved`, `setup_complete` | `page_type`, `setup_task` |
| `setup_model_select`, `setup_fit_confirmed`, `setup_addon_add`, `setup_addon_remove`, `setup_review` | `page_type`, `setup_task`, optional `product_slug` |
| `cj_click`, `retailer_click` | `page_type`, `product_slug`, `cta_position`, optional `setup_task` |
| `affiliate_click` | `page_type`, `cta_position`, `product_slug`, `category`, `discount` |
| `list_add` | `page_type`, `cta_position`, `product_slug`, `category` |
| `quiz_start` | `page_type` |
| `quiz_complete` | `page_type`, `goal`, `ecosystem`, `budget`, `installation`, `extra`, `result_count` |
| `calculator_used` | `page_type`, `device_type`, optional `estimated_savings` for manual watts only. For `thermostat` send no inputs or results. Reset and invalid forms send no event. |
| `compare_open` | `page_type`, `cta_position` |
| `feed_follow` | `page_type`, `cta_position` |
| `experiment_exposure` | `page_type`, `experiment_id`, `variant_id`, `assignment_version`, `mutual_exclusion_group`, `assignment_bucket` |

Every accepted dispatched event also contains a generated `event_id`, `consent_state=accepted`, privacy-safe session ID, a pathname without query/fragment, device class, market, and first-touch UTM fields when present. Pathnames are decoded for inspection and become `/redacted` when they contain unsafe encoding, URL-like content, PII, secrets, phone/email patterns, or unsafe characters. `campaign` and `experiment` are optional, bounded identifiers. Unknown event names, unknown fields, URL-like values (including arbitrary URI schemes such as `data:`/`javascript:`, protocol-relative, `www.`, mailto, and tel forms), unsafe strings, obvious PII/secrets, query fragments, and unbounded values are rejected rather than emitted. The boundary is intentionally conservative: any dotted value ending in an alphabetic label of two or more characters is treated as a bare domain and rejected; numeric technical version endings such as `zigbee.3.0` remain valid.

The context also includes `page_location=https://flowhome.dev<sanitized pathname>`, `page_referrer=''`, and the fixed `page_title=FlowHome`. It never reads the document title or referrer and never uses the browser's origin/query/fragment for these fields. The canonical origin remains fixed in isolated local verification artifacts; distinguish test traffic by device preview, not by URL. These overrides intentionally sacrifice referrer and page-title reporting to minimize data. Current tests establish local ordering and payloads, not Google's external behavior.

## Deduplication and attribution

The home hero uses the catalog category slug for analytics, separately from its human-readable category label. Initial HTML and every carousel selection use the same key; a missing or malformed key removes the previous category instead of falling back to display text. This keeps hero and catalog attribution comparable without changing visible copy.

Unknown discounts are omitted, not sent as zero. Templates project only `displayDiscountPct` from the authorized commerce boundary; absent evidence and expired deals remove the attribute, and quiz results have no discount field. Carousel updates remove the previous product's discount when the next product has none. Empty/whitespace DOM attributes are also omitted. The raw dispatcher still accepts a valid explicit numeric zero, which is distinct from missing evidence; no source adapter supplies zero as a fallback.

`setupAnalytics()` and delegated CTA binding are idempotent. An explicit `event_id` or `dedupe_key` is accepted once per event name; distinct clicks without either remain distinct. In-page dispatch is synchronous; outbound CTA dispatch is deferred and rechecks consent before enqueue. Neither calls `preventDefault`, awaits a provider, or changes an Amazon URL.

Delegated CTAs include `discount` only when the attribute is present. Supplying an unknown key with an undefined value to the raw dispatcher still fails validation; the DOM adapter must not create such keys for comparison or RSS events. `list_add` is not inferred from a click on a toggle: the cart emits a local `flowhome:list-added` notification only after its unique-item count increases. The optional analytics listener validates its limited product/category/CTA fields and consent before dispatch. Removal, invalid items and corrupt-state no-ops emit no addition; the local notification is not an analytics request and imports no analytics runtime into the always-available cart.

Each event explicitly replaces absent allowlisted optional fields with JavaScript `undefined` in the same message, before applying its current sanitized values. This prevents prior product, discount, quiz or experiment fields from surviving in GTM's persistent data model. JSON serialization omits these undefined entries; GTM variables must not supply fallbacks from prior events. The local test models retained field state; verify undefined handling and omission in the real GTM/GA4 payload separately.

`experiment_exposure` is the only experiment event. Its assignment bucket is an integer from 0 through 9999; the listed fields plus the existing `event_id` and optional `dedupe_key` are the complete event payload. Exposure is consent-gated, session-scoped, emitted after variant application, and rolled back when a first provider push fails. The experiment uses the allowlisted identifier form `exposure-<experiment>-<version>-<variant>` for `dedupe_key`; colon-delimited URI-like values are rejected by the privacy boundary. No assignment or storage occurs before consent.

After accepted consent only, FlowHome reads and normalizes first-touch `utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, and `utm_term` from the inbound URL. Values are lowercase, limited to 80 safe characters, stored in `sessionStorage`, and preserved for that session unless storage is explicitly cleared. Session storage is untrusted input on every read: malformed JSON, non-string values, or any key outside this exact UTM allowlist is cleared and never merged into an event. Click IDs, referrers, raw query strings, and arbitrary URL values are never stored or forwarded. Amazon URLs never receive UTMs.

## Manual activation, verification, and rollback

`scripts/analytics/gtm-draft.mjs` builds a local import candidate from the exact reviewed workspace export (SHA-256 pinned, never overwritten). It has no network capability and cannot import or publish. Browser sanitization and generation share `src/lib/analytics-fields.js`. Nine exact-name custom-event triggers map only each event's allowlisted fields plus common context, below the 25-parameter budget. It preserves the paused Clarity tag and existing template, disables ecommerce forwarding, and introduces no global debug flag. The FlowHome session identifier maps to `flowhome_session_id`, not Google's native `session_id`; the local campaign identifier maps to `flowhome_campaign`, not Google's campaign object. Google tag campaign configuration reads only the five sanitized UTM variables. Imported variable resolution, attribution and provider behavior still require real preview verification. Do not generate a new seed hash merely to bypass a changed-workspace mismatch; inspect and reconcile changes first.

1. Use the owner's current authorization and verified GTM/GA4 access; do not repeatedly request an already granted approval. Provider conditions and consent requirements still apply.
2. Review all tags and destinations in the existing container, not only public build variables. A GTM-managed Clarity tag can load even with an empty `PUBLIC_CLARITY_ID`. Review automatic page/referrer/query collection separately from the sanitized custom-event payload.
3. Configure `PUBLIC_APP_ENV=production`, `PUBLIC_ANALYTICS_ENABLED=true`, the reviewed `PUBLIC_GTM_ID`, and matching `PUBLIC_GA4_ID` for the isolated verification artifact; never commit credentials or publish an unverified configuration. Map only this taxonomy in GTM/GA4, prevent optional parameters from carrying over between different events, and verify one accepted event in DebugView using device-only preview, not a global debug flag. Verify the developer-traffic filter before generating test traffic; debug mode alone does not exclude it from reports.
4. Verify rejected/unset emit zero measurement events and revocation clears optional runtime state and stops subsequent requests. Preserve the evidence; missing DebugView events alone do not prove zero network requests. Provider cookies require separate inspection.
5. Site-wide rollback restores the verified disabled artifact or rebuilds/publishes with `PUBLIC_ANALYTICS_ENABLED=false`. Removing `PUBLIC_GTM_ID` while leaving analytics enabled fails the build; changing environment variables alone does not alter an existing artifact. Consent revocation independently stops the current visitor's runtime.

## Shopping measurements in V9

The public release and the local studio have separate GTM drafts. Use only the draft generated from the exact build being released. The older site has nine events. The V9 draft has 25. Never publish a container simply because a draft exists.

Only committed choices are counted. Selecting the current model again, opening a shared link, refreshing prices or restoring a plan does not count as a new model selection. The first accepted interaction starts the configurator. The optional review step means pressing the review button. Saving a plan is separate from a store exit. An exit with a validated SwitchBot URL and matching variant SID emits only `cj_click`. Other store links emit `retailer_click`, and Amazon uses `affiliate_click`. The event never includes the destination, the SID, the exact budget or the saved plan.

Do not emit a browser purchase. The private report reconciles CJ postings for the publisher and property, including corrections. Its input SID identifies an entry variant and cannot identify a visitor. See [private reporting](operations/private-measurement.md).

## Lifecycle boundary (Block 7)

Implementation references: [Google privacy parameters and immediate opt-out](https://developers.google.com/tag-platform/security/guides/privacy), [consent initialization before GTM](https://developers.google.com/tag-platform/security/guides/consent). Consulted 2026-09-12; these describe provider mechanisms, not evidence of FlowHome production activation.

Lifecycle email consent is a separate, explicit preference and is never an analytics event or analytics-consent signal. Lifecycle addresses, unsubscribe tokens, and preference payloads are excluded from analytics, logs, and URLs; one-click tokens live only in a URL fragment and the browser removes it before the request. Delivery, open, click, and conversion values are **Unknown** until an approved provider supplies lawful source evidence.

## V24 · Buyer decisions

The consent-gated fit_decision event takes page_type, a fixed cta_position and an optional product_slug for the garage controller or Blind Tilt. The positions are floor_mop, floor_vacuum, motor_direct, motor_accessory, motor_confirmed, motor_unclear, motor_clear, blind_nearby, blind_remote, blind_owned and quiz_saved_setup. It fires on an explicit change or successful setup save. Restoring a page or reading an existing choice does not generate an event. Never send a model label typed by a user, measurements, search text or an exact budget.

The reviewed GTM draft builder reads the shared event contract. Generate and review a fresh draft before any external activation. Verify the tag, consent, existing cta_position mapping and data receipt separately. The income reader counts actions, not unique visitors, from this event in its own section. Missing, sampled, thresholded or unmapped reports do not imply zero. Returning to the prior site version ends new emissions. Roll back the GTM version separately if deployed.

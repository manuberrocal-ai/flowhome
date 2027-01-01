# FlowHome Commercial Link Runbook

`npm run links:check` is a strict local health monitor. It makes no network request, Amazon probe, scrape, provider call, or data update. It parses repository URLs and source CTA contracts only. Set `LINK_CHECK_REPORT_PATH` to an explicit report file when machine-readable JSON is needed; the command never overwrites catalog data.

## Contract

Amazon assigned the new store ID on 2026-12-28. Activate its links in production with the redesign. Keep the previous public release unchanged until the owner authorizes that release. Run `npm run build` to verify the generated Amazon buttons, destination ASINs, cart and retired ID. To repeat the local artifact check run `node scripts/qa/amazon-build.mjs`. Untagged research citations are separate from purchase actions. Do not follow affiliate links for testing.

After release, compare the public product buttons and the quiz with the verified artifact. Record the date of activation separately from enrollment. A tagged link does not prove a sale or final application approval. If a gate fails, stop the release. Retain the previous artifact for recovery and keep traffic campaigns paused until the active identifier is verified.

- HTTPS and `amazon.com`/`www.amazon.com` only.
- Product links must be `/dp/{ASIN}` with exactly one query parameter: `tag=flowhomedev-20`.
- Cart links must be `/gp/aws/cart/add.html` with exactly one `AssociateTag=flowhomedev-20` plus paired valid `ASIN.N` and positive `Quantity.N` parameters; no other parameters are allowed.
- No UTM, click ID, user/dynamic subtag, cloaking, redirect destination, duplicate tag, arbitrary query parameter, username/password, non-default port, or fragment.
- Source retailer CTAs must be direct `<a>` elements with a literal validated URL or recognized affiliate/cart expression, `data-fh-amazon-cta`, `_blank`, exact `rel="nofollow sponsored noopener" referrerpolicy="strict-origin"`, and a safe `data-cta-position`. Buttons and missing/unknown hrefs are broken.

## Severity and response

| Status | Meaning | Severity | Response |
| --- | --- | --- | --- |
| `broken` | Contract parsing or validation failed | High | Stop release/repair the exact reported path; rerun the check. The CLI exits nonzero. |
| `stale` | Local freshness date is older than 90 days | Medium | Review source evidence manually; update only through approved catalog maintenance. The CLI warns and reports it. |
| `unknown` | No usable local freshness date | Low | Record the gap; do not infer live Amazon availability. |
| `valid` | Local format and freshness metadata pass | Informational | This is not proof of live retailer availability. |
| `retired` | Historical dates retained with the manual amounts and ratings removed | Informational | Wait for authorized, current evidence. Keep the source dates unchanged. |
| `archived` | Editorial campaign withdrawn | Informational | Keep the historical record out of the UI and RSS. Destination validation still runs. |
| `expired` or `upcoming` | Unarchived campaign outside its time window | Informational | Hold until eligible. An expired campaign needs a new documented offer. |
| `needs_evidence` | Editorial dates cover the current time | Review | The approved catalog independently requires current terms, stock and promotion rights. |

Use `npm run commerce:status` and the private [maintenance workflow](commerce-cycle-local.md#catalog-maintenance) for current coverage. The 90-day link warning is an editorial triage threshold. Actual prices and availability expire under the stricter commercial policy.

The current alert mechanism is CI/nonzero command exit only; no external alert integration is claimed. The owner is **Commercial/Engineering owner (unassigned)**. Repair `broken` findings before release, review `stale` findings in the next weekly review, and place `unknown` freshness gaps in the backlog.

If a broken finding appears, preserve the report, repair the local direct URL/CTA contract, and rerun the focused test plus `npm run links:check`. Do not click, scrape, probe, or activate Amazon to diagnose it. Amazon account state, link performance, revenue, conversion, dashboards, and provider data are **Unknown/external**. Roll back an unsafe deployment by restoring the prior validated direct link; never add a cloaking layer.

## Amazon referral information

Use direct HTTPS anchors with `referrerpolicy="strict-origin"` on tagged Amazon product, search and cart actions, including dynamically created buttons. A browser that permits referrers can send the HTTPS origin only, without the current path, query or fragment. Preserve `noopener` and both sponsorship tokens. Keep other retailers and citations on their existing policies. A referrer does not replace an Associates tag or prove a sale. See [Amazon participation requirements, item 30](https://affiliate-program.amazon.com/help/operating/participation/).

Check the static contract with the link monitor and postbuild audit. Exercise dynamic actions in an isolated browser with all outbound traffic blocked. Restore the previously verified deployment if checks fail. No affiliate link should be followed for testing.

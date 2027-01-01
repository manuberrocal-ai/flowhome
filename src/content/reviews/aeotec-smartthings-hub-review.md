---
title: "Aeotec GP-AEOHUBV3US Review for SmartThings"
description: "Document-based guide to US regional Z-Wave support. For SmartThings, look for the Aeotec GP-AEOHUBV3US, not Smart Home Hub 2. Check the model before you buy."
pubDate: 2026-07-15
updatedDate: 2027-01-01
buyingNotes:
  benefit: "Connect supported US Z-Wave and Zigbee devices to SmartThings."
  tradeoff: "Check each device in the app. You may already have a suitable hub."
productSlug: aeotec-smartthings-hub
category: smart-hub
tags: ["smart home", "review", "smart-hub", "Matter", "Zigbee"]
featured: false
qualityScore: 8
sources:
  - label: "Aeotec SmartThings hub migration requirements and reset warning"
    url: "https://aeotec.freshdesk.com/support/solutions/articles/6000247809-migrate-your-old-hub-to-smart-home-hub"
    accessedAt: "2027-01-01"
  - label: "Aeotec Smart Home Hub 2 model numbers and radios"
    url: "https://aeotec.freshdesk.com/support/solutions/articles/6000287531-smart-home-hub-2-technical-specification"
    accessedAt: "2027-01-01"
  - label: "Aeotec Water Sensor 8 and SmartThings hubs with Z-Wave"
    url: "https://aeotec.freshdesk.com/support/solutions/articles/6000281309-water-sensor-8-with-smartthings"
    accessedAt: "2027-01-01"
  - label: "Aeotec Smart Home Hub initial setup and registration"
    url: "https://aeotec.freshdesk.com/support/solutions/articles/6000240326-how-to-setup-smart-home-hub"
    accessedAt: "2026-09-05"
  - label: "Aeotec V3 regional models and technical specifications"
    url: "https://aeotec.freshdesk.com/support/solutions/articles/6000240466-smart-home-hub-technical-specifications"
    accessedAt: "2026-09-05"
  - label: "Aeotec Smart Home Hub manufacturer protocols and FAQ"
    url: "https://aeotec.com/products/aeotec-smartthings-hub/"
    accessedAt: "2026-09-04"
  - label: "Aeotec Matter controller and Thread explanation"
    url: "https://aeotec.com/matter/"
    accessedAt: "2026-09-04"
---

## Quick verdict

If you use SmartThings and want to connect a US Z-Wave device, look for **GP-AEOHUBV3US** on the box. The [US V3 specifications](https://aeotec.freshdesk.com/support/solutions/articles/6000240466-smart-home-hub-technical-specifications) list a 908.4 MHz Z-Wave radio. Aeotec's newer [Smart Home Hub 2](https://aeotec.freshdesk.com/support/solutions/articles/6000287531-smart-home-hub-2-technical-specification) carries the US model number **GP-AEOHUBV4US** and lacks that radio.

This review is based on manufacturer documentation, not a physical evaluation. We haven't checked the seller's current package, price, ratings or individual accessory pairings.

## Can I keep my Z-Wave sensors when I replace my SmartThings hub?

**If the replacement has no Z-Wave radio, those sensors will stay offline after migration.** Check the model printed on the box before you order. If your current hub already handles the alerts you need, you may be able to keep it.

For example, the [Aeotec Water Sensor 8](https://aeotec.freshdesk.com/support/solutions/articles/6000281309-water-sensor-8-with-smartthings) can pair directly with a compatible Z-Wave hub such as the US V3. Hub 2 cannot pair with it directly. For a new pairing, Aeotec recommends installing its Water Sensor 8 Edge driver first to get the full set of controls in SmartThings.

Before you use **Replace Hub**, check both models and firmware against [Aeotec’s migration guide](https://aeotec.freshdesk.com/support/solutions/articles/6000247809-migrate-your-old-hub-to-smart-home-hub). Both hubs must be in the same SmartThings Location, with no devices connected to the new hub. **The transfer factory resets the old hub.** Afterward, test each alert and routine you rely on.

## Key specifications and features

Aeotec describes the hub as a SmartThings controller, including a Matter-controller role and Thread-border-router functionality. That is different from a bridge that exposes a limited set of another manufacturer's accessories to an existing Matter platform.

The manufacturer's FAQ directs buyers to compatible devices in the SmartThings app. Make a list of the actual models you need, not just their protocol names. Regional radio versions, firmware, the available device integration, and the particular command or sensor event all matter. This article does not certify those combinations.

## Installation and regional model checks

Check the exact hardware generation and region on the seller’s label. The US model in the [catalog record](/product/aeotec-smartthings-hub/#identity-evidence) is GP-AEOHUBV3US, not Smart Home Hub 2. European and Australian versions use different Z-Wave frequencies. If the listing only says “SmartThings,” ask the seller for a photo of the model label before ordering.

Aeotec recommends Ethernet for initial setup; its wireless connection uses 2.4 GHz Wi-Fi with WPA2. Registration requires the SmartThings app, a Samsung account, and the hub's QR code or serial number. Allow registration and updates to finish. The [installation checklist](/product/aeotec-smartthings-hub/#installation-checks) covers initial setup, not the separate work of migrating devices and validating household routines.

## Strengths and tradeoffs

The documented controller role is relevant if the household wants SmartThings to coordinate devices rather than merely import one accessory family into another app. Protocol coverage can be a useful selection criterion once exact device support is confirmed.

The tradeoffs are integration scope and operating conditions. Aeotec distinguishes some local automation capability from functions requiring internet access, such as remote control and cloud services. Do not infer that the complete home will keep working offline. Plan which routines are essential and confirm their dependencies before migrating devices.

## Comparison context and buyer fit

[Aqara Hub M2](/review/aqara-hub-m2-review/) and [SwitchBot Hub 2](/review/switchbot-hub-2-review/) provide documented bridge paths for particular supported accessory families. Aeotec's controller role is a different choice. This review has no current evidence that one option is cheapest, fastest, most reliable, or universally compatible.

Use [the three-way hub comparison](/compare/aqara-hub-m2-vs-switchbot-hub-2-vs-aeotec-smartthings-hub/) and [smart-hub buying guide](/best/best-smart-hubs-for-matter-zigbee/) to organize the shortlist. Before purchase, identify the current hub model, confirm the device list, and document how household members will access the app. Consider migration effort as well as hardware.

## FAQ

**Does Aeotec document Matter and Zigbee?** Yes, on its Smart Home Hub product page. Model and firmware verification are still required for the actual purchase.

**Does a supported protocol guarantee a supported device?** No. Consult the integration and device list for the exact model and function.

**Who should consider it?** Buyers who want a SmartThings controller and have checked their intended devices.

**Does FlowHome earn a commission?** As an Amazon Associate, FlowHome may earn from qualifying purchases.

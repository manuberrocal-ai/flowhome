---
name: FlowHome Editorial
description: Calm, practical guidance for choosing a US smart-home setup.
colors:
  primary: "#00665c"
  primary-hover: "#00483f"
  ink: "#122338"
  canvas: "#fcfaf6"
  panel: "#f8f6f0"
  muted: "#55616c"
  divider: "#c7cac4"
  hover-surface: "#f0f4ef"
  border-card: "#d9ddd7"
  border-panel: "#deded5"
  existing-device-surface: "#f0f4ee"
typography:
  display:
    fontFamily: "Georgia, 'Times New Roman', serif"
    fontSize: "clamp(2.6rem, 4.8vw, 4.6rem)"
    fontWeight: 700
    lineHeight: 1.02
    letterSpacing: "-.035em"
  body:
    fontFamily: "'Inter Variable', sans-serif"
rounded:
  image: ".25rem"
  control: ".5rem"
  card: ".6rem"
spacing:
  section: "2.5rem"
  group: "1.25rem"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "#ffffff"
    rounded: "{rounded.control}"
    padding: ".75rem 1.1rem"
    height: "48px"
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
---

## Overview

Creative direction: a practical home journal. Warm paper, navy text and a restrained teal accent make decisions easy to scan. The original FlowHome wordmark remains the identity asset. This replaces the saturated blue hero and ornamental gradients at the owner's request on December 16, 2026.

The implementation is in `src/styles/editorial.css`. Existing tools and content remain available. New retailer updates appear only when the local evidence gates admit them.

## Colors

Teal identifies actions and selected emphasis. Navy carries headings and reading text. Warm surfaces and fine neutral dividers separate sections. Do not use a large blue background or a rainbow accent as the page's visual anchor.

## Typography

Georgia supplies editorial headlines; the installed, self-hosted Inter family supplies body text and controls. Product names remain sans serif. Mobile headlines reduce to 2.65rem; text wraps without clipping. Avoid making every label a headline.

## Layout

The desktop home places four task links beside a living-room illustration. At 768px it becomes one column, with task links before the image. Eligible retailer updates follow the hero and precede static research. The lamp comparison is a complementary guide further down the page. Product grids become three columns on desktop and one on small screens.

## Elevation & Depth

Thin rules and warm surfaces establish groups. Product cards use a subtle `0 3px 14px #12233806` shadow. Controls change color and move up one pixel on hover; reduced-motion users receive no movement.

## Shapes

Images have lightly rounded corners. Buttons and comparison cards use restrained corners. Preserve the original logo's proportions and transparent PNG favicon.

## Components

Primary buttons have white text, teal backgrounds and a minimum 48px height. Need links use original line icons and at least 60px height on mobile. Visible focus styles, consent controls, native filters and saved-list controls remain intact. Retailer cards show a timestamp beside a current price; old or unverified prices are removed.

## Do's and Don'ts

- Do keep the choice useful without an account or a photograph.
- Do distinguish an illustrative scene from documented product evidence.
- Do make the retailer-update area follow eligible data, including its empty state.
- Don't give a low-return accessory a permanent featured position.
- Don't invent discounts, tests, reviews or a newest-generation claim.
- Don't replace missing product photographs with unrelated category artwork.

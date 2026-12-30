---
name: "Haazri — Warm Terracotta & Slate"
description: "A crisp, high-legibility light-mode design system for multi-company attendance and payroll, pairing warm terracotta brand authority with graded semantic attendance tones."
---

## Overview

Haazri is a multi-company attendance and payroll system built for small industrial and manufacturing businesses (such as foundries, workshops, and sheds) and their auditors. The interface must feel trustworthy, immediate, and calm under daily operational pressure—equally fast for a supervisor marking 30 workers on a phone at the factory gate and for an admin or auditor reviewing a full month's register on a desktop.

The visual direction is **Warm Terracotta & Slate**: a light-mode, tonal-layered operational aesthetic that preserves the company's warm terracotta brand identity while replacing harsh, ungraded spreadsheet colors with calibrated warm-paper surfaces, crisp slate typography, and distinct, colorblind-safe attendance status tones.

## Colors

The palette pairs a deep **Terracotta** (`#781F00` / `#9A3412`) primary for brand authority and primary actions with warm-paper neutral surfaces (`#FFF8F5`, `#FCF2EB`, `#FFFFFF`) and cool **Slate** secondary tones. Every attendance state—Present, Half Day, Absent, Paid Leave, Holiday, and Weekly Off—uses a dedicated semantic container and foreground pair so status badges and matrix cells scan effortlessly without visual noise.

- **Primary & Primary Container:** Anchors the company header, active navigation indicators, and primary confirmation actions.
- **Warm Paper Surfaces:** Stepped tonal containers (`surface-container-lowest` `#FFFFFF` for data cards and tables over `surface` `#FFF8F5` and `surface-container-low` `#FCF2EB`) create hierarchy without heavy drop shadows.
- **Semantic Attendance States:** Dedicated `present` (forest green), `halfday` (warm amber), `absent` (crimson), `leave` (indigo-violet), and `holiday` (teal) pairs ensure every status badge and cell meets WCAG AA 4.5:1 contrast.

```yaml
colors:
  light:
    primary: "#781F00"
    on-primary: "#FFFFFF"
    primary-container: "#9A3412"
    on-primary-container: "#FFBDA9"
    secondary: "#515F74"
    on-secondary: "#FFFFFF"
    secondary-container: "#D5E3FC"
    on-secondary-container: "#57657A"
    tertiary: "#633300"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#854600"
    on-tertiary-container: "#FFBF8C"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#93000A"
    background: "#FFF8F5"
    on-background: "#1F1B17"
    surface: "#FFF8F5"
    surface-dim: "#E2D8D2"
    surface-bright: "#FFF8F5"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#FCF2EB"
    surface-container: "#F6ECE6"
    surface-container-high: "#F0E6E0"
    surface-container-highest: "#EAE1DA"
    on-surface: "#1F1B17"
    surface-variant: "#FCDCD3"
    on-surface-variant: "#57423C"
    outline: "#8B716A"
    outline-variant: "#DEC0B7"
    inverse-surface: "#342F2B"
    inverse-on-surface: "#F9EFE8"
    inverse-primary: "#FFB59F"
    present: "#006D30"
    on-present: "#FFFFFF"
    present-container: "#C5FFCA"
    on-present-container: "#00210A"
    halfday: "#9B4500"
    on-halfday: "#FFFFFF"
    halfday-container: "#FFDBCA"
    on-halfday-container: "#331200"
    absent: "#B91C1C"
    on-absent: "#FFFFFF"
    absent-container: "#FFDAD6"
    on-absent-container: "#410002"
    leave: "#7331DF"
    on-leave: "#FFFFFF"
    leave-container: "#EBDDFF"
    on-leave-container: "#250059"
    holiday: "#006A63"
    on-holiday: "#FFFFFF"
    holiday-container: "#B2FFF5"
    on-holiday-container: "#00201D"
  dark:
    primary: "#FFB59F"
    on-primary: "#5F1600"
    primary-container: "#9A3412"
    on-primary-container: "#FFBDA9"
    secondary: "#B9C7DF"
    on-secondary: "#233144"
    secondary-container: "#3C4A5E"
    on-secondary-container: "#ABB9D1"
    tertiary: "#FFB77D"
    on-tertiary: "#4D2600"
    tertiary-container: "#854600"
    on-tertiary-container: "#FFBF8C"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000A"
    on-error-container: "#FFDAD6"
    background: "#17130F"
    on-background: "#EAE1DA"
    surface: "#17130F"
    surface-dim: "#17130F"
    surface-bright: "#3E3834"
    surface-container-lowest: "#110D0A"
    surface-container-low: "#1F1B17"
    surface-container: "#231F1B"
    surface-container-high: "#2E2925"
    surface-container-highest: "#393430"
    on-surface: "#EAE1DA"
    surface-variant: "#57423C"
    on-surface-variant: "#DEC0B7"
    outline: "#A68B83"
    outline-variant: "#57423C"
    inverse-surface: "#EAE1DA"
    inverse-on-surface: "#342F2B"
    inverse-primary: "#A53C19"
    present: "#79DB8D"
    on-present: "#003916"
    present-container: "#005323"
    on-present-container: "#95F8A7"
    halfday: "#FFB68E"
    on-halfday: "#532200"
    halfday-container: "#763300"
    on-halfday-container: "#FFDBCA"
    absent: "#FFB4AB"
    on-absent: "#690005"
    absent-container: "#93000B"
    on-absent-container: "#FFDAD6"
    leave: "#D3BBFF"
    on-leave: "#3F008D"
    leave-container: "#5B00C5"
    on-leave-container: "#EBDDFF"
    holiday: "#51DBCE"
    on-holiday: "#003733"
    holiday-container: "#00504A"
    on-holiday-container: "#B2FFF5"
```

## Typography

A three-role technical pairing balances geometric warmth with high-density scannability: **Plus Jakarta Sans** for page titles, company headers, and KPI numerals; **Instrument Sans** for worker names, controls, and operational copy; and **Source Code Pro** with tabular numerals for worker IDs (`W01`), attendance codes (`P`, `H`, `A`, `L`, `O`, `F`), overtime hours (`+2h`), and dates.

```yaml
typography:
  display-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 44px
    letterSpacing: -0.5px
  display-md-mobile:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 34px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 24px
    fontWeight: 700
    lineHeight: 32px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: -0.15px
  title-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.1px
  label-lg:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.1px
  label-sm:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.4px
  mono-md:
    fontFamily: "Source Code Pro"
    fontSize: 13px
    fontWeight: 600
    lineHeight: 18px
    letterSpacing: 0px
  mono-sm:
    fontFamily: "Source Code Pro"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 14px
    letterSpacing: 0.2px
```

## Layout & Spacing

The layout uses a **Fluid-to-Max-Width Grid** on a strict 8px base rhythm (with a 4px half-step for compact status pills and table cells). Desktop views anchor to a 1280px workspace with a sticky company header, a compact summary strip, and a full-width attendance register or daily marking list. Mobile views (`390px`) collapse to a single-column stream with a sticky date & progress bar at the top and thumb-sized worker cards with inline status pills.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 32px
  page-margin: 24px
```

## Elevation & Depth

Hierarchy relies on **tonal surface layering and crisp 1px hairline borders** (`outline-variant`) rather than heavy drop shadows. The main canvas sits on `surface` (`#FFF8F5`), summary strips and filter bars sit on `surface-container-low` (`#FCF2EB`), and interactive worker cards or table registers lift to `surface-container-lowest` (`#FFFFFF`) with subtle `1px` borders. Sticky headers and floating action bars use a faint ambient shadow only to separate scrolling content.

## Shapes

A **Crisp Soft** shape language keeps operational tools approachable without feeling toy-like: `8px` corners for cards, tables, and inputs; `6px` for attendance status pills and segmented buttons; and `full` (`9999px`) only for worker avatar initials or small status dots.

```yaml
rounded:
  sm: 4px
  DEFAULT: 6px
  md: 8px
  lg: 12px
  xl: 16px
  full: 9999px
```

## Motion & Micro-interaction

Motion is crisp and immediate, tuned for rapid data entry. Tapping an attendance status pill or toggling between `One day` and `Whole month` responds within `100ms` so supervisors can mark an entire shift without waiting on transitions. Overlays and drawers enter with a smooth `200ms` deceleration.

```yaml
motion:
  state-change:
    duration: 100ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone:** Plain-spoken, direct, and grounded in factory-floor and payroll clarity—never corporate jargon.
- **Capitalisation:** Sentence case for headings, buttons, and status labels (`Mark all present`, `Half day`, `Paid leave`).
- **Terminology:** Use `Worker` (with ID like `W01` and trade/role like `Furnace operator`), `Overtime` (`+2h`), `Weekly off`, and `Approved` / `Locked` consistently.
- **Action Labels:** Verb-first outcomes (`Mark all present`, `Save attendance`, `Lock month`) rather than generic `Submit`.
- **Numbers & Dates:** Tabular numerals everywhere (`28 Nov 2026`, `22 / 24 marked`, `+2h OT`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Chip** → `@components/chip.html` — `chip-action`, `chip-input`, `chip-with-icon`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`

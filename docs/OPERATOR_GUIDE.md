# `growth-core` Operator Guide

`growth-core` provides pure, zero-dependency strategy compilation, beyond-CTR metrics, per-app goal presets, and weekly retro verdicts.

## 1. Local Verification

```bash
npm test
```

## 2. Vendoring Into Consumer Repos

Never edit a vendored copy inside another repo. Update `growth-core`, test, then run:

```bash
node scripts/vendor.mjs --out /path/to/consumer/src/growth-core
node scripts/vendor.mjs --check --out /path/to/consumer/src/growth-core
```

## 3. Core Workflows

### A. Compile a Tenant Growth Playbook

```ts
import { compilePlaybook } from '@setandsignal/growth-core'

const playbook = compilePlaybook({
  preset: 'live_events',
  budget: { weeklyCapUsd: 60, stopFillPct: 0.8, maxActiveCampaignsPerTown: 2 },
  targets: { commitVelocityPct: 70, ownedSharePct: 40 },
})
```

### B. Score Per-App Beyond-CTR Loops

| Preset ID | App | Helper Function | Default Target / Watch |
| --- | --- | --- | --- |
| `opentix_show_sellout` | `ticketing` | `computeShowSelloutVelocity()` | `70%` / `50%` (T-48h) |
| `photobooth_capture` | `photobooth` | `computePhotoboothCaptureRate()` | `35%` / `20%` |
| `qr_to_ticket` | `qr-gen` | `computeQrToTicketConversion()` | `8%` / `4%` |
| `partner_affiliate` | `partners` | `computePartnerAffiliateYield()` | `4.0x` / `2.5x` net yield |
| `social_to_ticket` | `social-engine` | `computeSocialToTicketAttribution()` | `25%` / `12%` order share |

```ts
import { computeShowSelloutVelocity, evaluateAppGoal } from '@setandsignal/growth-core'

const velocity = computeShowSelloutVelocity({ ticketsSold: 76, capacity: 100, hoursRemaining: 36 })
const verdict = evaluateAppGoal('opentix_show_sellout', velocity.selloutVelocityPct, 100)
// verdict.status: 'win' | 'watch' | 'kill' | 'insufficient_data'
```

### C. Weekly Sellout Retro

Pass computed KPIs (including `null` for any uninstrumented channel) into `buildWeeklyRetro(goals, metrics)` and project the compact fleet payload with `buildGrowthSummaryBlock(goals, retro)`. Null KPIs are omitted automatically so dashboards render `—` instead of fake zeroes.

## 4. Safety & Data Integrity Rules

- Always pass `minSampleSize` (default `10`) to `evaluateAppGoal()` so tiny nights never trigger false kill verdicts.
- Never replace `null` with `0` before feeding `buildWeeklyRetro()` or `buildGrowthSummaryBlock()`.
- Review `overPayoutWarning: true` from `computePartnerAffiliateYield()` before settling promoter bonuses.

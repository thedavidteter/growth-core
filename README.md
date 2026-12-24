# growth-core

Zero-dependency MIT brick for repeatable, beyond-CTR growth operations across any multi-tenant app or local venue business.

## What is inside

- **Strategy Compiler (`src/compiler.ts`)** — 6-question interview tree (`INTERVIEW_QUESTIONS`) + deterministic `compilePlaybook()` turning answers into validated `GrowthGoals`, channel allocation slots, post-mix cadence, and kill/graduate rules.
- **Goals & Presets (`src/goals.ts`)** — 4 reusable presets (`live_events`, `local_service`, `saas_b2b`, `marketplace`) + `normalizeGrowthGoals()` for safe CAS persistence.
- **Beyond-CTR Pure Metrics (`src/metrics.ts`)** — Every ratio returns strict `null` when its denominator is zero or uninstrumented (never fake `0`s):
  - `computeCommitVelocity()` — commits/orders locked in before the lead window (e.g., T-48h presale velocity)
  - `computeOwnedChannelShare()` — share of orders from owned channels vs paid ads
  - `computeRepeatBuyerPct()` — share of cohort buyers returning across 2+ events/orders
  - `computeCostPerNewBuyer()` — paid ad spend divided by net-new buyers
  - `armSpendGap()` — imbalance detector between test arms
  - `rankNewestWindowWinners()` — ranks organic posts/creatives by outcome rate inside the newest window
- **Weekly Retro & Fleet Summary (`src/retro.ts`)** — `buildWeeklyRetro()` generates structured status verdicts (`win` | `on_track` | `watch` | `kill` | `insufficient_data`), actionable recommendations, and `buildGrowthSummaryBlock()` omits `null` KPIs cleanly for `/_platform/summary`.

## Vendoring

Copy `src/` + `MANIFEST.sha256` into any consumer repo (never edit vendored copies in place):

```bash
node scripts/vendor.mjs --out /path/to/consumer/src/growth-core
node scripts/vendor.mjs --check --out /path/to/consumer/src/growth-core
```

## Tests

```bash
npm test
```

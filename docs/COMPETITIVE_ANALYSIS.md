# Competitive Analysis — `growth-core`

`growth-core` is the pure, zero-dependency growth math and strategy-compilation brick for the Set & Signal fleet. It competes conceptually with **vanity-metric analytics layers and fragmented growth spreadsheets** used by live-event producers, agencies, and indie SaaS founders.

## Head-to-Head Matrix

| Capability | GA4 / Looker Studio | Metricool / Sprout Social | Spreadsheets + Ad Manager | `growth-core` |
| --- | --- | --- | --- | --- |
| Primary optimization | Pageviews, bounce, CTR | Likes, reach, follower growth | Manual CPC/CTR guesses | **Beyond-CTR outcomes**: sell-out velocity, capture rate, QR-to-ticket, affiliate yield, social-to-ticket |
| Zero-denominator honesty | Frequently charts `0%` on missing tags | Mixes unmeasured posts into averages | `#DIV/0!` or `IFERROR(..., 0)` | **Strict `null`** whenever denominator is zero or uninstrumented |
| Anti-overload ad caps | None | None | Manual reminders | Compiled `stopFillPct` (default 80%), `weeklyCapUsd`, `maxActiveCampaignsPerTown` |
| Per-app reusable presets | Custom dashboard per app | Generic social templates | Rebuilt per spreadsheet | **4 business-motion presets + 5 per-app loop presets** |
| Ecosystem integration | JS tag bloat, cookie banners | Isolated social silo | Copy/paste CSVs | Pure ES module vendored anywhere (`platform-core` / `bench-ops` / `setandsignal` / `social-engine`) |
| Marginal cost / deps | Heavy SDK / SaaS seats | $22–$249+/mo | Founder hours/week | **$0, 0 runtime deps, MIT** |

## Why Beyond-CTR Wins for Local Shows & Solo Operators

1. **CTR lies on small rooms:** A 4% CTR on a $50 ad spend that sells zero tickets wastes 100% of margin. `computeCostPerNewBuyer()` and `computeShowSelloutVelocity()` enforce stop-loss decisions automatically.
2. **Stop spending on winners:** Once a show hits 80% capacity (`stopFillRatio`), `computeShowSelloutVelocity()` flips `stopPaidAds: true` so the remaining budget shifts to behind-pace nights.
3. **Owned audiences beat rented reach:** Tracking `computeOwnedChannelShare()` and `computePhotoboothCaptureRate()` quantifies how fast one event compounds into zero-CAC email/SMS demand for the next event.
4. **Partner accountability:** `computePartnerAffiliateYield()` grades promoters on **net retained revenue per $1 paid**, flagging payouts over 30% of gross (`overPayoutWarning`).

## Known Trade-offs (Honest Boundaries)

- `growth-core` is intentionally **pure calculation logic** — it does not store events, scrape Meta/YouTube APIs, or execute ad pauses itself.
- Upstream apps (`ticketing`, `photobooth`, `qr-gen`, `partners`, `social-engine`) are responsible for emitting accurate event counts and passing explicit `null` when telemetry is absent.

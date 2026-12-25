/**
 * app-presets.ts — Per-app Beyond-CTR goal presets and pure metric calculators.
 *
 * Covers the 5 core conversion loops across the Set & Signal ecosystem:
 *  - opentix_show_sellout  (OpenTix show sell-out velocity)
 *  - photobooth_capture    (Together, Please photobooth-to-subscriber capture rate)
 *  - qr_to_ticket          (QR-Gen → OpenTix QR-to-ticket conversion)
 *  - partner_affiliate     (Partners affiliate yield & commission efficiency)
 *  - social_to_ticket      (Social Engine → OpenTix social-to-ticket attribution)
 *
 * Contract: Every ratio returns strict `null` when its denominator is zero or
 * uninstrumented — NEVER a fake `0` that masks missing telemetry.
 * Zero dependencies; zero brand-specific strings.
 */
import type { KpiStatus } from './retro.ts'

export type AppGoalPresetId =
  | 'opentix_show_sellout'
  | 'photobooth_capture'
  | 'qr_to_ticket'
  | 'partner_affiliate'
  | 'social_to_ticket'

export type AppMetricDirection = 'higher_better' | 'lower_better'

export interface AppGoalPreset {
  id: AppGoalPresetId
  appSlug: string
  label: string
  primaryMetricKey: string
  primaryMetricLabel: string
  unit: 'pct' | 'usd' | 'ratio'
  direction: AppMetricDirection
  targetValue: number
  watchFloorValue: number
  windowHours: number
  description: string
  recommendedActionOnMiss: string
  guardrails: readonly string[]
}

export interface AppGoalConfig {
  schemaVersion: '0.1.0'
  presetId: AppGoalPresetId
  targetValue: number
  watchFloorValue: number
  windowHours: number
  minSampleSize: number
  enabled: boolean
}

export interface AppGoalEvaluation {
  presetId: AppGoalPresetId
  metricKey: string
  actual: number | null
  target: number
  watchFloor: number
  sampleSize: number
  minSampleSize: number
  status: KpiStatus
  recommendation: string
}

const round1 = (n: number): number => Math.round(n * 10) / 10
const round2 = (n: number): number => Math.round(n * 100) / 100

export const APP_GOAL_PRESETS: Readonly<Record<AppGoalPresetId, Readonly<AppGoalPreset>>> = Object.freeze({
  opentix_show_sellout: Object.freeze({
    id: 'opentix_show_sellout',
    appSlug: 'ticketing',
    label: 'OpenTix Show Sell-Out Velocity',
    primaryMetricKey: 'selloutVelocityPct',
    primaryMetricLabel: 'T-48h capacity sold (%)',
    unit: 'pct',
    direction: 'higher_better',
    targetValue: 70,
    watchFloorValue: 50,
    windowHours: 48,
    description: 'Tracks how fast ticket capacity clears before doors so ad spend stops early on winners and redirects to behind-pace nights.',
    recommendedActionOnMiss: 'Trigger waitlist/SMS presale nudge and rotate the behind-pace show into campaign slot 2.',
    guardrails: Object.freeze([
      'Stop paid conversion spend once fill reaches 80% of room capacity.',
      'Separate comp tickets from paid tickets when computing velocity.',
      'Never report 0% velocity when room capacity is unset (strict null).',
    ]),
  }),

  photobooth_capture: Object.freeze({
    id: 'photobooth_capture',
    appSlug: 'photobooth',
    label: 'Photobooth-to-Subscriber Capture Rate',
    primaryMetricKey: 'captureRatePct',
    primaryMetricLabel: 'Opted-in guests per booth session (%)',
    unit: 'pct',
    direction: 'higher_better',
    targetValue: 35,
    watchFloorValue: 20,
    windowHours: 24,
    description: 'Measures how effectively booth sessions convert ephemeral fun into consented, owned email/SMS subscribers.',
    recommendedActionOnMiss: 'Keep consent prompt concise on the share screen and enable QR/SMS instant handoff on roam mode.',
    guardrails: Object.freeze([
      'Count only explicit, double-checked consent opt-ins (never pre-checked boxes).',
      'Pass SHA-256 contact hashes across handoff events instead of raw PII.',
      'Respect Free-tier SMS caps; fall back to instant QR/email share when capped.',
    ]),
  }),

  qr_to_ticket: Object.freeze({
    id: 'qr_to_ticket',
    appSlug: 'qr-gen',
    label: 'QR-to-Ticket Conversion Rate',
    primaryMetricKey: 'qrConversionPct',
    primaryMetricLabel: 'Completed ticket orders / tracked QR scans (%)',
    unit: 'pct',
    direction: 'higher_better',
    targetValue: 8,
    watchFloorValue: 4,
    windowHours: 168,
    description: 'Connects physical venue posters, table tents, and screen QRs directly to settled OpenTix orders.',
    recommendedActionOnMiss: 'Audit landing page mobile speed, tighten CTA copy on the poster template, and retire underperforming placements.',
    guardrails: Object.freeze([
      'Carry qr_id and utm_campaign through checkout so offline prints prove ROI.',
      'Exclude bot/health-check hits from denominator when instrumented.',
      'Return strict null when zero scans are recorded.',
    ]),
  }),

  partner_affiliate: Object.freeze({
    id: 'partner_affiliate',
    appSlug: 'partners',
    label: 'Partner Affiliate Yield',
    primaryMetricKey: 'netYieldRatio',
    primaryMetricLabel: 'Net retained revenue per $1 partner payout',
    unit: 'ratio',
    direction: 'higher_better',
    targetValue: 4.0,
    watchFloorValue: 2.5,
    windowHours: 720,
    description: 'Evaluates venue/promoter referral codes on net retained margin rather than vanity click volume.',
    recommendedActionOnMiss: 'Re-tier commission caps or shift promo kits to higher-converting partner venues.',
    guardrails: Object.freeze([
      'Track settled (non-refunded) revenue only.',
      'Flag payouts exceeding 30% of gross attributed order revenue.',
      'Keep attribution window explicit and consistent across settlement cycles.',
    ]),
  }),

  social_to_ticket: Object.freeze({
    id: 'social_to_ticket',
    appSlug: 'social-engine',
    label: 'Social-to-Ticket Attribution',
    primaryMetricKey: 'attributedOrderSharePct',
    primaryMetricLabel: 'Ticket orders attributed to social posts (%)',
    unit: 'pct',
    direction: 'higher_better',
    targetValue: 25,
    watchFloorValue: 12,
    windowHours: 168,
    description: 'Replaces likes and CTR with actual ticket orders tied to published posts, Reels, and Stories via UTMs.',
    recommendedActionOnMiss: 'Promote the highest-converting newest-window organic clip and attach direct ticket UTMs to Stories/comments.',
    guardrails: Object.freeze([
      'Always auto-tag outbound social links with utm_source, utm_medium, and utm_campaign.',
      'Do not double-count orders attributed to paid ads as organic social wins.',
      'Require a minimum impression/order sample before issuing a kill verdict.',
    ]),
  }),
})

export function getAppGoalPreset(id: AppGoalPresetId): Readonly<AppGoalPreset> {
  return APP_GOAL_PRESETS[id]
}

export function listAppGoalPresets(): ReadonlyArray<Readonly<AppGoalPreset>> {
  return Object.values(APP_GOAL_PRESETS)
}

export function normalizeAppGoalConfig(
  presetId: AppGoalPresetId,
  overrides: Partial<Omit<AppGoalConfig, 'schemaVersion' | 'presetId'>> = {},
): AppGoalConfig {
  const preset = APP_GOAL_PRESETS[presetId]
  if (!preset) {
    throw new Error(`Unknown app goal preset: ${String(presetId)}`)
  }
  const maxVal = preset.unit === 'pct' ? 100 : 100_000
  const clampPositive = (v: unknown, fallback: number, min = 0.1, max = maxVal): number => {
    const n = Number(v)
    if (!Number.isFinite(n)) return fallback
    return Math.min(max, Math.max(min, n))
  }
  const targetValue = round2(clampPositive(overrides.targetValue, preset.targetValue))
  const watchFloorValue = round2(
    Math.min(
      targetValue,
      clampPositive(overrides.watchFloorValue, preset.watchFloorValue, 0, targetValue),
    ),
  )
  const windowHours = Math.round(clampPositive(overrides.windowHours, preset.windowHours, 1, 2160))
  const minSampleSize = Math.round(clampPositive(overrides.minSampleSize, 10, 1, 100_000))
  return {
    schemaVersion: '0.1.0',
    presetId,
    targetValue,
    watchFloorValue,
    windowHours,
    minSampleSize,
    enabled: typeof overrides.enabled === 'boolean' ? overrides.enabled : true,
  }
}

export interface ShowSelloutVelocityResult {
  selloutVelocityPct: number | null
  remainingTickets: number | null
  ticketsPerHourNeeded: number | null
  stopPaidAds: boolean
}

/**
 * Compute OpenTix show sell-out velocity and pacing.
 * Strict `null` ratios when capacity <= 0.
 */
export function computeShowSelloutVelocity(input: {
  ticketsSold: number
  capacity: number
  hoursRemaining?: number | null
  stopFillRatio?: number
}): ShowSelloutVelocityResult {
  const cap = Number(input?.capacity)
  if (!Number.isFinite(cap) || cap <= 0) {
    return { selloutVelocityPct: null, remainingTickets: null, ticketsPerHourNeeded: null, stopPaidAds: false }
  }
  const sold = Math.max(0, Number(input?.ticketsSold) || 0)
  const stopRatio = Math.min(1, Math.max(0.1, Number(input?.stopFillRatio ?? 0.8) || 0.8))
  const pct = round1((sold / cap) * 100)
  const remaining = Math.max(0, Math.round(cap - sold))
  const hrs = Number(input?.hoursRemaining)
  const ticketsPerHourNeeded = Number.isFinite(hrs) && hrs > 0 ? round2(remaining / hrs) : null
  return {
    selloutVelocityPct: pct,
    remainingTickets: remaining,
    ticketsPerHourNeeded,
    stopPaidAds: sold / cap >= stopRatio,
  }
}

/** % of photobooth sessions producing an explicit consented subscriber opt-in. */
export function computePhotoboothCaptureRate(input: {
  optedInGuests: number
  totalSessions: number
}): number | null {
  const sessions = Number(input?.totalSessions)
  if (!Number.isFinite(sessions) || sessions <= 0) return null
  const optedIn = Math.max(0, Number(input?.optedInGuests) || 0)
  return round1((optedIn / sessions) * 100)
}

/** % of tracked QR scans converting into completed ticket orders. */
export function computeQrToTicketConversion(input: {
  ticketOrders: number
  qrScans: number
}): number | null {
  const scans = Number(input?.qrScans)
  if (!Number.isFinite(scans) || scans <= 0) return null
  const orders = Math.max(0, Number(input?.ticketOrders) || 0)
  return round1((orders / scans) * 100)
}

export interface PartnerAffiliateYieldResult {
  grossRevenueUsd: number
  payoutUsd: number
  netRetainedUsd: number
  netYieldRatio: number | null
  effectiveCommissionPct: number | null
  referralConversionPct: number | null
  overPayoutWarning: boolean
}

/**
 * Evaluate partner affiliate yield strictly on net retained revenue.
 * Returns `null` ratios whenever their denominator is zero.
 */
export function computePartnerAffiliateYield(input: {
  affiliateRevenueUsd: number
  affiliatePayoutUsd: number
  referralOrders?: number
  referralClicks?: number
}): PartnerAffiliateYieldResult {
  const gross = Math.max(0, Number(input?.affiliateRevenueUsd) || 0)
  const payout = Math.max(0, Number(input?.affiliatePayoutUsd) || 0)
  const net = round2(gross - payout)
  const netYieldRatio = payout > 0 ? round2(net / payout) : null
  const effectiveCommissionPct = gross > 0 ? round1((payout / gross) * 100) : null
  const clicks = Number(input?.referralClicks)
  const orders = Math.max(0, Number(input?.referralOrders) || 0)
  const referralConversionPct = Number.isFinite(clicks) && clicks > 0 ? round1((orders / clicks) * 100) : null
  return {
    grossRevenueUsd: round2(gross),
    payoutUsd: round2(payout),
    netRetainedUsd: net,
    netYieldRatio,
    effectiveCommissionPct,
    referralConversionPct,
    overPayoutWarning: effectiveCommissionPct !== null && effectiveCommissionPct > 30,
  }
}

export interface SocialAttributionResult {
  attributedOrderSharePct: number | null
  ordersPerThousandImpressions: number | null
  revenuePerOrderUsd: number | null
}

/**
 * Evaluate Social Engine → OpenTix ticket attribution beyond CTR.
 */
export function computeSocialToTicketAttribution(input: {
  attributedOrders: number
  totalOrders: number
  attributedRevenueUsd?: number
  postImpressions?: number
}): SocialAttributionResult {
  const attributed = Math.max(0, Number(input?.attributedOrders) || 0)
  const total = Number(input?.totalOrders)
  const impressions = Number(input?.postImpressions)
  const rev = Math.max(0, Number(input?.attributedRevenueUsd) || 0)
  return {
    attributedOrderSharePct: Number.isFinite(total) && total > 0 ? round1((attributed / total) * 100) : null,
    ordersPerThousandImpressions:
      Number.isFinite(impressions) && impressions > 0 ? round2((attributed / impressions) * 1000) : null,
    revenuePerOrderUsd: attributed > 0 ? round2(rev / attributed) : null,
  }
}

/** Evaluate a single app-preset metric against its normalized goal config. */
export function evaluateAppGoal(
  presetId: AppGoalPresetId,
  actual: number | null,
  sampleSize: number,
  overrides: Partial<Omit<AppGoalConfig, 'schemaVersion' | 'presetId'>> = {},
): AppGoalEvaluation {
  const preset = APP_GOAL_PRESETS[presetId]
  const cfg = normalizeAppGoalConfig(presetId, overrides)
  const n = Math.max(0, Math.floor(Number(sampleSize) || 0))

  if (actual === null || !Number.isFinite(actual) || n < cfg.minSampleSize) {
    return {
      presetId,
      metricKey: preset.primaryMetricKey,
      actual: actual !== null && Number.isFinite(actual) ? actual : null,
      target: cfg.targetValue,
      watchFloor: cfg.watchFloorValue,
      sampleSize: n,
      minSampleSize: cfg.minSampleSize,
      status: 'insufficient_data',
      recommendation: `Collect at least ${cfg.minSampleSize} sample unit(s) before judging ${preset.label}.`,
    }
  }

  let status: KpiStatus
  if (preset.direction === 'higher_better') {
    if (actual >= cfg.targetValue) status = 'win'
    else if (actual >= cfg.watchFloorValue) status = 'watch'
    else status = 'kill'
  } else {
    if (actual <= cfg.targetValue) status = 'win'
    else if (actual <= cfg.watchFloorValue) status = 'watch'
    else status = 'kill'
  }

  return {
    presetId,
    metricKey: preset.primaryMetricKey,
    actual,
    target: cfg.targetValue,
    watchFloor: cfg.watchFloorValue,
    sampleSize: n,
    minSampleSize: cfg.minSampleSize,
    status,
    recommendation:
      status === 'win'
        ? `${preset.label} hit target (${actual} vs ${cfg.targetValue}). Keep allocation steady or test next scaling lever.`
        : preset.recommendedActionOnMiss,
  }
}

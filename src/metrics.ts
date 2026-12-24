/**
 * metrics.ts — Pure Beyond-CTR outcome metrics.
 *
 * Contract: Every ratio returns strict `null` when its denominator is zero or
 * uninstrumented — NEVER a fake `0` that masks missing telemetry.
 */

export const DEFAULT_PAID_AD_TAGS: readonly string[] = Object.freeze([
  'ad',
  'meta',
  'fb',
  'ig',
  'ig_ad',
  'fb_ad',
  'paid',
  'cpc',
  'cpm',
  'boost',
  'retarget',
])

const round1 = (n: number): number => Math.round(n * 10) / 10
const round2 = (n: number): number => Math.round(n * 100) / 100

export interface CommitVelocityInput {
  /** Committed seats/orders paid before the lead window cutoff (e.g. T-48h). */
  committedBeforeWindow: number
  /** Room/offer capacity (denominator). */
  capacity: number
}

/** % of capacity committed before the lead window (strict `null` when capacity <= 0). */
export function computeCommitVelocity(input: CommitVelocityInput): number | null {
  const cap = Number(input?.capacity)
  if (!Number.isFinite(cap) || cap <= 0) return null
  const committed = Math.max(0, Number(input?.committedBeforeWindow) || 0)
  return round1((committed / cap) * 100)
}

export interface OwnedChannelOrder {
  source?: string | null
  channel?: string | null
  utmSource?: string | null
  utmMedium?: string | null
  tag?: string | null
  paid?: boolean
}

export function isPaidOrder(order: OwnedChannelOrder, paidTags: readonly string[] = DEFAULT_PAID_AD_TAGS): boolean {
  if (order.paid === true) return true
  const tagSet = new Set(paidTags.map((t) => String(t).trim().toLowerCase()))
  const fields = [order.source, order.channel, order.utmSource, order.utmMedium, order.tag]
  for (const f of fields) {
    const raw = String(f ?? '').trim().toLowerCase()
    if (!raw) continue
    if (tagSet.has(raw)) return true
    const parts = raw.split(/[-_\s:/]+/)
    if (parts.some((p) => tagSet.has(p))) return true
  }
  return false
}

/** % of total attributed orders originating from non-paid (owned/direct/repeat) channels. */
export function computeOwnedChannelShare(
  orders: readonly OwnedChannelOrder[],
  paidTags: readonly string[] = DEFAULT_PAID_AD_TAGS,
): number | null {
  if (!Array.isArray(orders) || orders.length === 0) return null
  let owned = 0
  for (const o of orders) {
    if (!isPaidOrder(o, paidTags)) owned++
  }
  return round1((owned / orders.length) * 100)
}

export interface BuyerEventRow {
  buyerKey: string
  eventId: string
}

/** % of cohort buyers who appear across 2+ distinct events/orders. */
export function computeRepeatBuyerPct(
  rows: readonly BuyerEventRow[],
  cohortKeys?: readonly string[],
): number | null {
  if (!Array.isArray(rows) || rows.length === 0) return null
  const eventsByBuyer = new Map<string, Set<string>>()
  for (const r of rows) {
    const bk = String(r?.buyerKey ?? '').trim()
    if (!bk) continue
    let set = eventsByBuyer.get(bk)
    if (!set) { set = new Set<string>(); eventsByBuyer.set(bk, set) }
    const eid = String(r?.eventId ?? '').trim()
    if (eid) set.add(eid)
  }
  const cohort = Array.isArray(cohortKeys) && cohortKeys.length > 0
    ? [...new Set(cohortKeys.map((k) => String(k ?? '').trim()).filter(Boolean))]
    : [...eventsByBuyer.keys()]
  if (cohort.length === 0) return null
  let repeats = 0
  for (const bk of cohort) {
    if ((eventsByBuyer.get(bk)?.size || 0) >= 2) repeats++
  }
  return round1((repeats / cohort.length) * 100)
}

/** Paid spend divided by net-new buyers acquired (strict `null` when newBuyers <= 0 or spend invalid). */
export function computeCostPerNewBuyer(spendUsd: number, newBuyers: number): number | null {
  const spend = Number(spendUsd)
  const buyers = Number(newBuyers)
  if (!Number.isFinite(spend) || spend < 0) return null
  if (!Number.isFinite(buyers) || buyers <= 0) return null
  return round2(spend / buyers)
}

export interface SpendArm {
  id: string
  spendUsd: number
}

export interface ArmSpendGapResult {
  minArmId: string
  maxArmId: string
  minSpendUsd: number
  maxSpendUsd: number
  gapUsd: number
  gapRatio: number | null
  imbalanced: boolean
}

/** Detects skewed delivery across test arms (strict `null` when fewer than 2 arms or zero total spend). */
export function armSpendGap(arms: readonly SpendArm[], warnRatio = 1.5): ArmSpendGapResult | null {
  if (!Array.isArray(arms) || arms.length < 2) return null
  const valid = arms.map((a) => ({ id: String(a.id), spendUsd: Math.max(0, Number(a.spendUsd) || 0) }))
  const total = valid.reduce((s, a) => s + a.spendUsd, 0)
  if (total <= 0) return null
  valid.sort((a, b) => a.spendUsd - b.spendUsd)
  const min = valid[0]
  const max = valid[valid.length - 1]
  const gapRatio = min.spendUsd > 0 ? round2(max.spendUsd / min.spendUsd) : null
  return {
    minArmId: min.id,
    maxArmId: max.id,
    minSpendUsd: round2(min.spendUsd),
    maxSpendUsd: round2(max.spendUsd),
    gapUsd: round2(max.spendUsd - min.spendUsd),
    gapRatio,
    imbalanced: min.spendUsd === 0 ? max.spendUsd > 0 : (max.spendUsd / min.spendUsd) >= warnRatio,
  }
}

export interface OrganicPostCandidate {
  id: string
  publishedAt: string | number
  impressions: number
  saves?: number
  shares?: number
  clicks?: number
  conversions?: number
  goal?: string
}

export interface RankedOrganicWinner extends OrganicPostCandidate {
  outcomeScore: number
  conversionRatePct: number | null
}

/**
 * Ranks organic posts published inside the newest window (`windowDays` before `nowMs`)
 * using weighted beyond-CTR signals (conversions > shares > saves > clicks).
 */
export function rankNewestWindowWinners(
  posts: readonly OrganicPostCandidate[],
  opts: { windowDays?: number; nowMs?: number; minImpressions?: number; limit?: number } = {},
): RankedOrganicWinner[] {
  if (!Array.isArray(posts) || posts.length === 0) return []
  const nowMs = typeof opts.nowMs === 'number' && Number.isFinite(opts.nowMs) ? opts.nowMs : Date.now()
  const windowDays = Math.max(1, Number(opts.windowDays) || 14)
  const minImpressions = Math.max(0, Number(opts.minImpressions) || 50)
  const limit = Math.max(1, Math.round(Number(opts.limit) || 5))
  const cutoffMs = nowMs - windowDays * 86_400_000

  const scored: RankedOrganicWinner[] = []
  for (const p of posts) {
    const ts = typeof p.publishedAt === 'number' ? p.publishedAt : Date.parse(String(p.publishedAt || ''))
    if (!Number.isFinite(ts) || ts < cutoffMs || ts > nowMs + 86_400_000) continue
    const imp = Math.max(0, Number(p.impressions) || 0)
    if (imp < minImpressions) continue
    const saves = Math.max(0, Number(p.saves) || 0)
    const shares = Math.max(0, Number(p.shares) || 0)
    const clicks = Math.max(0, Number(p.clicks) || 0)
    const conv = Math.max(0, Number(p.conversions) || 0)
    const weighted = conv * 12 + shares * 4 + saves * 3 + clicks * 1
    const outcomeScore = round2((weighted / imp) * 1000)
    const conversionRatePct = imp > 0 ? round2((conv / imp) * 100) : null
    scored.push({ ...p, outcomeScore, conversionRatePct })
  }
  scored.sort((a, b) => b.outcomeScore - a.outcomeScore)
  return scored.slice(0, limit)
}

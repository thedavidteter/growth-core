/**
 * goals.ts — Reusable growth-goal schemas, presets, and safe normalization.
 * Zero dependencies, zero brand-specific strings.
 */

export type PlaybookPresetId = 'live_events' | 'local_service' | 'saas_b2b' | 'marketplace'
export type ReinvestBasis = 'gross' | 'net'
export type ExperimentStatus = 'planned' | 'running' | 'won' | 'killed' | 'inconclusive'

export interface GrowthTargets {
  /** Lead window before event/close (hours) for commit velocity, e.g. 48 for T-48h presales. */
  commitWindowHours: number
  /** Target % (0–100) of capacity/goal committed inside commitWindowHours. */
  commitVelocityPct: number
  /** Target % (0–100) of conversions driven by owned channels (email/SMS/direct/repeat). */
  ownedSharePct: number
  /** Target % (0–100) of cohort buyers who are repeat buyers. */
  repeatBuyerPct: number
  /** Kill threshold in USD for cost per net-new buyer. */
  killCostPerNewBuyerUsd: number
  /** Consecutive weeks hitting core KPIs before graduating/expanding budget. */
  graduationConsecutiveWeeks: number
}

export interface GrowthBudget {
  reinvestOn: boolean
  basis: ReinvestBasis
  /** Share of revenue or net margin reinvested (0–1). */
  share: number
  /** Stop ticket/acquisition spend once fill reaches this ratio (0–1). */
  stopFillPct: number
  /** Maximum weekly reinvested ad spend (USD). */
  weeklyCapUsd: number
  /** Maximum per-event/per-night ad spend (USD). */
  perNightCapUsd: number
  /** Hard cap on simultaneous active conversion campaigns per town/segment. */
  maxActiveCampaignsPerTown: number
  /** Fixed weekly floor (USD) reserved for coming-soon/waitlist regions. */
  comingSoonFloorWeeklyUsd: number
  /** Whether private/high-ticket inquiries draw from a separate deposit-funded pool. */
  separatePrivateBudget: boolean
}

export interface GrowthCadence {
  /** Maximum organic feed posts per day on each active local/regional channel. */
  maxFeedPostsPerDay: number
  /** Maximum organic feed posts per week on the parent/brand umbrella channel. */
  parentPostsPerWeek: number
  /** Channels permitted to carry direct urgency/last-call messaging. */
  urgencyChannels: string[]
  /** When true, cold paid traffic only sees native blend-in content (no direct offer cards). */
  blendInColdOnly: boolean
  /** Optional tight geo radius (miles) for daytime/lunch-style offers. */
  daytimeRadiusMiles: number | null
}

export interface GrowthRegionBucket {
  code: string
  towns: string[]
  note?: string
}

export interface GrowthRegions {
  anchor: GrowthRegionBucket | null
  secondary: GrowthRegionBucket | null
  comingSoon: string[]
  floorAllocationOrder: string[]
}

export interface GrowthExperiment {
  id: string
  startedAt: string
  kind: string
  hypothesis: string
  primaryMetric: string
  status: ExperimentStatus
}

export interface GrowthGoals {
  schemaVersion: '0.1.0'
  preset: PlaybookPresetId
  targets: GrowthTargets
  budget: GrowthBudget
  cadence: GrowthCadence
  regions: GrowthRegions
  activeExperiment: GrowthExperiment | null
  updatedAt: string | null
  updatedBy: string | null
}

export const PLAYBOOK_PRESETS: Readonly<Record<PlaybookPresetId, Readonly<{
  label: string
  description: string
  targets: GrowthTargets
  budget: GrowthBudget
  cadence: GrowthCadence
}>>> = Object.freeze({
  live_events: Object.freeze({
    label: 'Live Events & Local Shows',
    description: 'Optimizes for early presale velocity, repeat attendance, owned-channel share, and low-CAC sellouts without ad fatigue.',
    targets: {
      commitWindowHours: 48,
      commitVelocityPct: 65,
      ownedSharePct: 35,
      repeatBuyerPct: 30,
      killCostPerNewBuyerUsd: 4,
      graduationConsecutiveWeeks: 3,
    },
    budget: {
      reinvestOn: true,
      basis: 'net' as const,
      share: 0.5,
      stopFillPct: 0.8,
      weeklyCapUsd: 40,
      perNightCapUsd: 25,
      maxActiveCampaignsPerTown: 2,
      comingSoonFloorWeeklyUsd: 25,
      separatePrivateBudget: true,
    },
    cadence: {
      maxFeedPostsPerDay: 1,
      parentPostsPerWeek: 3,
      urgencyChannels: ['stories', 'email', 'sms'],
      blendInColdOnly: true,
      daytimeRadiusMiles: 2,
    },
  }),
  local_service: Object.freeze({
    label: 'Local Service & Field Media',
    description: 'Optimizes for booked deposits inside lead window, referral/repeat clients, and territory discipline.',
    targets: {
      commitWindowHours: 168,
      commitVelocityPct: 60,
      ownedSharePct: 45,
      repeatBuyerPct: 40,
      killCostPerNewBuyerUsd: 35,
      graduationConsecutiveWeeks: 4,
    },
    budget: {
      reinvestOn: true,
      basis: 'net' as const,
      share: 0.25,
      stopFillPct: 0.85,
      weeklyCapUsd: 150,
      perNightCapUsd: 50,
      maxActiveCampaignsPerTown: 2,
      comingSoonFloorWeeklyUsd: 25,
      separatePrivateBudget: false,
    },
    cadence: {
      maxFeedPostsPerDay: 1,
      parentPostsPerWeek: 3,
      urgencyChannels: ['email', 'sms'],
      blendInColdOnly: true,
      daytimeRadiusMiles: null,
    },
  }),
  saas_b2b: Object.freeze({
    label: 'SaaS / Self-Serve Software',
    description: 'Optimizes for activated trials within 48h, organic/owned signups, and net-new paying org CAC.',
    targets: {
      commitWindowHours: 48,
      commitVelocityPct: 50,
      ownedSharePct: 50,
      repeatBuyerPct: 65,
      killCostPerNewBuyerUsd: 40,
      graduationConsecutiveWeeks: 4,
    },
    budget: {
      reinvestOn: false,
      basis: 'net' as const,
      share: 0.2,
      stopFillPct: 1,
      weeklyCapUsd: 200,
      perNightCapUsd: 50,
      maxActiveCampaignsPerTown: 2,
      comingSoonFloorWeeklyUsd: 0,
      separatePrivateBudget: false,
    },
    cadence: {
      maxFeedPostsPerDay: 1,
      parentPostsPerWeek: 3,
      urgencyChannels: ['email'],
      blendInColdOnly: true,
      daytimeRadiusMiles: null,
    },
  }),
  marketplace: Object.freeze({
    label: 'Two-Sided Marketplace / Listings',
    description: 'Balances supply onboarding and repeat demand across geographies without over-spending in immature cities.',
    targets: {
      commitWindowHours: 72,
      commitVelocityPct: 55,
      ownedSharePct: 40,
      repeatBuyerPct: 35,
      killCostPerNewBuyerUsd: 12,
      graduationConsecutiveWeeks: 3,
    },
    budget: {
      reinvestOn: true,
      basis: 'net' as const,
      share: 0.35,
      stopFillPct: 0.85,
      weeklyCapUsd: 100,
      perNightCapUsd: 30,
      maxActiveCampaignsPerTown: 2,
      comingSoonFloorWeeklyUsd: 25,
      separatePrivateBudget: false,
    },
    cadence: {
      maxFeedPostsPerDay: 1,
      parentPostsPerWeek: 3,
      urgencyChannels: ['stories', 'email', 'sms'],
      blendInColdOnly: true,
      daytimeRadiusMiles: null,
    },
  }),
})

const isObj = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v)
const clamp = (n: unknown, min: number, max: number, fallback: number): number => {
  const num = Number(n)
  if (!Number.isFinite(num)) return fallback
  return Math.min(max, Math.max(min, num))
}
const cleanStrList = (v: unknown, fallback: string[] = []): string[] => {
  if (!Array.isArray(v)) return [...fallback]
  const seen = new Set<string>()
  const out: string[] = []
  for (const item of v) {
    const s = String(item ?? '').trim()
    if (s && !seen.has(s)) { seen.add(s); out.push(s) }
  }
  return out
}
const cleanBucket = (v: unknown): GrowthRegionBucket | null => {
  if (!isObj(v)) return null
  const code = String(v.code ?? '').trim()
  if (!code) return null
  const out: GrowthRegionBucket = { code, towns: cleanStrList(v.towns) }
  if (typeof v.note === 'string' && v.note.trim()) out.note = v.note.trim().slice(0, 240)
  return out
}
const cleanExperiment = (v: unknown): GrowthExperiment | null => {
  if (!isObj(v)) return null
  const kind = String(v.kind ?? '').trim()
  const hypothesis = String(v.hypothesis ?? '').trim()
  if (!kind && !hypothesis) return null
  const statusRaw = String(v.status ?? 'planned').trim().toLowerCase()
  const validStatuses: ExperimentStatus[] = ['planned', 'running', 'won', 'killed', 'inconclusive']
  const status = (validStatuses.includes(statusRaw as ExperimentStatus) ? statusRaw : 'planned') as ExperimentStatus
  return {
    id: String(v.id ?? `exp-${kind || 'custom'}`).trim().slice(0, 80),
    startedAt: String(v.startedAt ?? '').trim().slice(0, 32),
    kind: kind.slice(0, 64),
    hypothesis: hypothesis.slice(0, 320),
    primaryMetric: String(v.primaryMetric ?? 'commitVelocityPct').trim().slice(0, 64),
    status,
  }
}

export function normalizeGrowthGoals(input: unknown, basePreset: PlaybookPresetId = 'live_events'): GrowthGoals {
  const raw = isObj(input) ? input : {}
  const presetCandidate = String(raw.preset ?? basePreset) as PlaybookPresetId
  const preset: PlaybookPresetId = Object.prototype.hasOwnProperty.call(PLAYBOOK_PRESETS, presetCandidate)
    ? presetCandidate
    : basePreset
  const d = PLAYBOOK_PRESETS[preset]

  const rt = isObj(raw.targets) ? raw.targets : {}
  const rb = isObj(raw.budget) ? raw.budget : {}
  const rc = isObj(raw.cadence) ? raw.cadence : {}
  const rr = isObj(raw.regions) ? raw.regions : {}

  const basis: ReinvestBasis = rb.basis === 'gross' ? 'gross' : (rb.basis === 'net' ? 'net' : d.budget.basis)
  const daytimeRaw = rc.daytimeRadiusMiles === null
    ? null
    : (rc.daytimeRadiusMiles === undefined ? d.cadence.daytimeRadiusMiles : clamp(rc.daytimeRadiusMiles, 0.25, 100, 2))

  return {
    schemaVersion: '0.1.0',
    preset,
    targets: {
      commitWindowHours: Math.round(clamp(rt.commitWindowHours, 1, 2160, d.targets.commitWindowHours)),
      commitVelocityPct: Math.round(clamp(rt.commitVelocityPct, 1, 100, d.targets.commitVelocityPct) * 10) / 10,
      ownedSharePct: Math.round(clamp(rt.ownedSharePct, 0, 100, d.targets.ownedSharePct) * 10) / 10,
      repeatBuyerPct: Math.round(clamp(rt.repeatBuyerPct, 0, 100, d.targets.repeatBuyerPct) * 10) / 10,
      killCostPerNewBuyerUsd: Math.round(clamp(rt.killCostPerNewBuyerUsd, 0.5, 5000, d.targets.killCostPerNewBuyerUsd) * 100) / 100,
      graduationConsecutiveWeeks: Math.round(clamp(rt.graduationConsecutiveWeeks, 1, 26, d.targets.graduationConsecutiveWeeks)),
    },
    budget: {
      reinvestOn: typeof rb.reinvestOn === 'boolean' ? rb.reinvestOn : d.budget.reinvestOn,
      basis,
      share: Math.round(clamp(rb.share, 0, 1, d.budget.share) * 1000) / 1000,
      stopFillPct: Math.round(clamp(rb.stopFillPct, 0.1, 1, d.budget.stopFillPct) * 1000) / 1000,
      weeklyCapUsd: Math.round(clamp(rb.weeklyCapUsd, 0, 100000, d.budget.weeklyCapUsd) * 100) / 100,
      perNightCapUsd: Math.round(clamp(rb.perNightCapUsd, 0, 50000, d.budget.perNightCapUsd) * 100) / 100,
      maxActiveCampaignsPerTown: Math.round(clamp(rb.maxActiveCampaignsPerTown, 1, 20, d.budget.maxActiveCampaignsPerTown)),
      comingSoonFloorWeeklyUsd: Math.round(clamp(rb.comingSoonFloorWeeklyUsd, 0, 10000, d.budget.comingSoonFloorWeeklyUsd) * 100) / 100,
      separatePrivateBudget: typeof rb.separatePrivateBudget === 'boolean' ? rb.separatePrivateBudget : d.budget.separatePrivateBudget,
    },
    cadence: {
      maxFeedPostsPerDay: Math.round(clamp(rc.maxFeedPostsPerDay, 0, 10, d.cadence.maxFeedPostsPerDay)),
      parentPostsPerWeek: Math.round(clamp(rc.parentPostsPerWeek, 0, 21, d.cadence.parentPostsPerWeek)),
      urgencyChannels: cleanStrList(rc.urgencyChannels, d.cadence.urgencyChannels),
      blendInColdOnly: typeof rc.blendInColdOnly === 'boolean' ? rc.blendInColdOnly : d.cadence.blendInColdOnly,
      daytimeRadiusMiles: daytimeRaw,
    },
    regions: {
      anchor: cleanBucket(rr.anchor),
      secondary: cleanBucket(rr.secondary),
      comingSoon: cleanStrList(rr.comingSoon),
      floorAllocationOrder: cleanStrList(rr.floorAllocationOrder),
    },
    activeExperiment: cleanExperiment(raw.activeExperiment),
    updatedAt: typeof raw.updatedAt === 'string' && raw.updatedAt.trim() ? raw.updatedAt.trim() : null,
    updatedBy: typeof raw.updatedBy === 'string' && raw.updatedBy.trim() ? raw.updatedBy.trim() : null,
  }
}

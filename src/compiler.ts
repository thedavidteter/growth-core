/**
 * compiler.ts — 6-question Strategy Compiler turning plain answers into validated
 * GrowthGoals, slot budgets, post-mix schedules, and kill/graduate guardrails.
 * Zero dependencies, zero brand-specific strings.
 */
import {
  PLAYBOOK_PRESETS,
  normalizeGrowthGoals,
  type GrowthGoals,
  type PlaybookPresetId,
  type ReinvestBasis,
} from './goals.ts'

export interface InterviewQuestion {
  id: string
  order: number
  title: string
  prompt: string
  key: string
  inputType: 'select' | 'region_buckets' | 'budget' | 'funnel' | 'cadence' | 'metrics'
  options?: Array<{ value: string; label: string }>
}

export const INTERVIEW_QUESTIONS: readonly InterviewQuestion[] = Object.freeze([
  {
    id: 'preset',
    order: 1,
    title: 'Business motion',
    prompt: 'Which conversion model matches this brand or tenant?',
    key: 'preset',
    inputType: 'select',
    options: [
      { value: 'live_events', label: 'Live events & local shows' },
      { value: 'local_service', label: 'Local service & field bookings' },
      { value: 'saas_b2b', label: 'SaaS / self-serve software' },
      { value: 'marketplace', label: 'Two-sided marketplace / listings' },
    ],
  },
  {
    id: 'regions',
    order: 2,
    title: 'Region rollout tiers',
    prompt: 'Which region is live (anchor), which is secondary (single pilot town), and which are coming-soon list builders?',
    key: 'regions',
    inputType: 'region_buckets',
  },
  {
    id: 'ad_budget',
    order: 3,
    title: 'Ad funding & anti-overload caps',
    prompt: 'How are ads funded (net vs gross reinvest share, stop-fill %, weekly/night caps, active campaign slot limit, coming-soon floor)?',
    key: 'budget',
    inputType: 'budget',
  },
  {
    id: 'funnel',
    order: 4,
    title: 'Cold blend-in vs warm urgency',
    prompt: 'Should cold paid traffic see native blend-in content only while direct offer/urgency stays on warm retargeting and owned channels?',
    key: 'funnel',
    inputType: 'funnel',
  },
  {
    id: 'cadence',
    order: 5,
    title: 'Feed post budget',
    prompt: 'What is the max organic feed posts/day per local channel and posts/week on the parent brand channel?',
    key: 'cadence',
    inputType: 'cadence',
  },
  {
    id: 'outcomes',
    order: 6,
    title: 'Beyond-CTR goals & kill rule',
    prompt: 'Set commit velocity target (%), owned-channel share (%), repeat-buyer (%), kill CAC ($), and consecutive-week graduation rule.',
    key: 'targets',
    inputType: 'metrics',
  },
])

export interface PlaybookAnswers {
  preset?: PlaybookPresetId
  regions?: GrowthGoals['regions']
  budget?: Partial<{
    reinvestOn: boolean
    basis: ReinvestBasis
    share: number
    stopFillPct: number
    weeklyCapUsd: number
    perNightCapUsd: number
    maxActiveCampaignsPerTown: number
    comingSoonFloorWeeklyUsd: number
    separatePrivateBudget: boolean
  }>
  cadence?: Partial<GrowthGoals['cadence']>
  targets?: Partial<GrowthGoals['targets']>
  activeExperiment?: GrowthGoals['activeExperiment']
  updatedBy?: string | null
  now?: string
}

export interface CompiledSlot {
  slot: number
  kind: string
  purpose: string
  rotationRule: string
}

export interface CompiledPlaybook {
  schemaVersion: '0.1.0'
  goals: GrowthGoals
  buckets: Array<{ id: string; label: string; fundingSource: string; weeklyCapUsd: number | null }>
  campaignSlots: CompiledSlot[]
  postMix: Array<{ goal: string; coldEligible: boolean; allowedChannels: string[] }>
  guardrails: string[]
}

export function compilePlaybook(answers: PlaybookAnswers = {}): CompiledPlaybook {
  const presetCandidate = answers.preset && Object.prototype.hasOwnProperty.call(PLAYBOOK_PRESETS, answers.preset)
    ? answers.preset
    : 'live_events'
  const base = PLAYBOOK_PRESETS[presetCandidate]
  const now = answers.now || new Date().toISOString()

  const goals = normalizeGrowthGoals({
    preset: presetCandidate,
    targets: { ...base.targets, ...(answers.targets || {}) },
    budget: { ...base.budget, ...(answers.budget || {}) },
    cadence: { ...base.cadence, ...(answers.cadence || {}) },
    regions: answers.regions || { anchor: null, secondary: null, comingSoon: [], floorAllocationOrder: [] },
    activeExperiment: answers.activeExperiment ?? null,
    updatedAt: now,
    updatedBy: answers.updatedBy ?? null,
  }, presetCandidate)

  const buckets: CompiledPlaybook['buckets'] = [
    {
      id: 'live_reinvest',
      label: 'Anchor / Live Conversion Pool',
      fundingSource: `${goals.budget.basis} margin × ${Math.round(goals.budget.share * 100)}% reinvest`,
      weeklyCapUsd: goals.budget.weeklyCapUsd,
    },
    {
      id: 'coming_soon_floor',
      label: 'Coming-Soon Waitlist & Talent Floor',
      fundingSource: 'Fixed weekly test floor',
      weeklyCapUsd: goals.budget.comingSoonFloorWeeklyUsd,
    },
  ]
  if (goals.budget.separatePrivateBudget) {
    buckets.push({
      id: 'private_inquiries',
      label: 'Private / High-Ticket Deposits Pool',
      fundingSource: 'Separate deposit-funded budget',
      weeklyCapUsd: null,
    })
  }

  const campaignSlots: CompiledSlot[] = []
  for (let i = 1; i <= goals.budget.maxActiveCampaignsPerTown; i++) {
    if (i === 1) {
      campaignSlots.push({
        slot: 1,
        kind: 'evergreen_roundup',
        purpose: 'Always-on weekly roundup / series campaign reusing a single ad set.',
        rotationRule: 'Refresh creative from organic newest-window winner; keep ad set warm.',
      })
    } else if (i === 2) {
      campaignSlots.push({
        slot: 2,
        kind: 'dynamic_behind_pace',
        purpose: 'Single hero or behind-pace event/offer slot.',
        rotationRule: `Rotate to next behind-pace item once fill reaches ${Math.round(goals.budget.stopFillPct * 100)}%.`,
      })
    } else {
      campaignSlots.push({
        slot: i,
        kind: 'experimental_slot',
        purpose: 'Reserved expansion or seasonal test slot.',
        rotationRule: `Pause if cost per new buyer exceeds $${goals.targets.killCostPerNewBuyerUsd}.`,
      })
    }
  }

  const postMix: CompiledPlaybook['postMix'] = [
    { goal: 'discovery', coldEligible: true, allowedChannels: ['feed', 'reels', 'stories'] },
    { goal: 'desire', coldEligible: true, allowedChannels: ['feed', 'reels'] },
    { goal: 'proof', coldEligible: true, allowedChannels: ['feed', 'reels', 'stories'] },
    { goal: 'ticket_sales', coldEligible: !goals.cadence.blendInColdOnly, allowedChannels: ['feed', 'stories', 'email', 'sms'] },
    { goal: 'urgency', coldEligible: false, allowedChannels: goals.cadence.urgencyChannels },
  ]

  const guardrails: string[] = [
    `Max ${goals.budget.maxActiveCampaignsPerTown} active conversion campaign(s) per town.`,
    `Stop conversion ad spend at ${Math.round(goals.budget.stopFillPct * 100)}% fill.`,
    `Kill creative/channel if cost per new buyer exceeds $${goals.targets.killCostPerNewBuyerUsd}.`,
    `Graduate budget only after ${goals.targets.graduationConsecutiveWeeks} consecutive weeks hitting target KPIs.`,
    `Cap organic feed at ${goals.cadence.maxFeedPostsPerDay}/day locally and ${goals.cadence.parentPostsPerWeek}/week on parent channel.`,
  ]
  if (goals.cadence.blendInColdOnly) {
    guardrails.push('Cold paid traffic receives native blend-in content only; direct offer/urgency hits warm & owned audiences.')
  }
  if (goals.cadence.daytimeRadiusMiles !== null) {
    guardrails.push(`Isolate daytime/lunch promos to a ${goals.cadence.daytimeRadiusMiles}-mile radius.`)
  }

  return {
    schemaVersion: '0.1.0',
    goals,
    buckets,
    campaignSlots,
    postMix,
    guardrails,
  }
}

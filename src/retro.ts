/**
 * retro.ts — Weekly Sellout Retro generator + `/_platform/summary` growth block builder.
 * Omits `null` / uninstrumented KPIs from the summary block so fleet dashboards show `—`.
 */
import type { GrowthGoals } from './goals.ts'

export type KpiStatus = 'win' | 'on_track' | 'watch' | 'kill' | 'insufficient_data'

export interface RetroMetricsInput {
  commitVelocityPct: number | null
  ownedSharePct: number | null
  repeatBuyerPct: number | null
  costPerNewBuyerUsd: number | null
  showsEvaluated: number
  ordersEvaluated: number
  paidSpendUsd: number | null
  newBuyers: number | null
  consecutiveWeeksOnTarget?: number
}

export interface KpiVerdict {
  key: 'commitVelocityPct' | 'ownedSharePct' | 'repeatBuyerPct' | 'costPerNewBuyerUsd'
  label: string
  actual: number | null
  target: number
  status: KpiStatus
  note: string
}

export interface WeeklyRetro {
  schemaVersion: '0.1.0'
  generatedAt: string
  preset: GrowthGoals['preset']
  overallStatus: KpiStatus
  graduationReady: boolean
  windowHours: number
  sample: {
    showsEvaluated: number
    ordersEvaluated: number
    paidSpendUsd: number | null
    newBuyers: number | null
    consecutiveWeeksOnTarget: number
  }
  kpis: KpiVerdict[]
  recommendations: string[]
}

export interface GrowthSummaryBlock {
  preset: GrowthGoals['preset']
  overallStatus: KpiStatus
  graduationReady: boolean
  showsEvaluated: number
  commitVelocityPct?: number
  ownedSharePct?: number
  repeatBuyerPct?: number
  costPerNewBuyerUsd?: number
  weeklyCapUsd: number
  comingSoonFloorWeeklyUsd: number
}

function judgeHigherBetter(actual: number | null, target: number): KpiStatus {
  if (actual === null || !Number.isFinite(actual)) return 'insufficient_data'
  if (actual >= target) return 'win'
  if (actual >= target * 0.8) return 'watch'
  return 'kill'
}

function judgeLowerBetter(actual: number | null, killCeiling: number): KpiStatus {
  if (actual === null || !Number.isFinite(actual)) return 'insufficient_data'
  if (actual <= killCeiling * 0.75) return 'win'
  if (actual <= killCeiling) return 'on_track'
  return 'kill'
}

export function buildWeeklyRetro(
  goals: GrowthGoals,
  metrics: RetroMetricsInput,
  generatedAt: string = new Date().toISOString(),
): WeeklyRetro {
  const consec = Math.max(0, Math.floor(Number(metrics.consecutiveWeeksOnTarget) || 0))
  const vCommit = judgeHigherBetter(metrics.commitVelocityPct, goals.targets.commitVelocityPct)
  const vOwned = judgeHigherBetter(metrics.ownedSharePct, goals.targets.ownedSharePct)
  const vRepeat = judgeHigherBetter(metrics.repeatBuyerPct, goals.targets.repeatBuyerPct)
  const vCac = judgeLowerBetter(metrics.costPerNewBuyerUsd, goals.targets.killCostPerNewBuyerUsd)

  const kpis: KpiVerdict[] = [
    {
      key: 'commitVelocityPct',
      label: `Commit velocity (T-${goals.targets.commitWindowHours}h)`,
      actual: metrics.commitVelocityPct,
      target: goals.targets.commitVelocityPct,
      status: vCommit,
      note: metrics.commitVelocityPct === null
        ? 'No dated capacity/order pairs inside window.'
        : `${metrics.commitVelocityPct}% vs ${goals.targets.commitVelocityPct}% target`,
    },
    {
      key: 'ownedSharePct',
      label: 'Owned-channel share',
      actual: metrics.ownedSharePct,
      target: goals.targets.ownedSharePct,
      status: vOwned,
      note: metrics.ownedSharePct === null
        ? 'No attributed orders evaluated.'
        : `${metrics.ownedSharePct}% vs ${goals.targets.ownedSharePct}% target`,
    },
    {
      key: 'repeatBuyerPct',
      label: 'Repeat-buyer share',
      actual: metrics.repeatBuyerPct,
      target: goals.targets.repeatBuyerPct,
      status: vRepeat,
      note: metrics.repeatBuyerPct === null
        ? 'No identified repeat buyers yet.'
        : `${metrics.repeatBuyerPct}% vs ${goals.targets.repeatBuyerPct}% target`,
    },
    {
      key: 'costPerNewBuyerUsd',
      label: 'Cost per new buyer',
      actual: metrics.costPerNewBuyerUsd,
      target: goals.targets.killCostPerNewBuyerUsd,
      status: vCac,
      note: metrics.costPerNewBuyerUsd === null
        ? 'No paid spend + new-buyer pair logged.'
        : `$${metrics.costPerNewBuyerUsd} vs $${goals.targets.killCostPerNewBuyerUsd} kill ceiling`,
    },
  ]

  const measurable = kpis.filter((k) => k.status !== 'insufficient_data')
  let overallStatus: KpiStatus = 'insufficient_data'
  if (measurable.length > 0) {
    if (measurable.some((k) => k.status === 'kill')) overallStatus = 'kill'
    else if (measurable.every((k) => k.status === 'win' || k.status === 'on_track')) overallStatus = 'win'
    else overallStatus = 'watch'
  }

  const recommendations: string[] = []
  if (vCommit === 'kill' || vCommit === 'watch') {
    recommendations.push(`Shift early-week creative toward presale incentive and owned-channel reminders before T-${goals.targets.commitWindowHours}h.`)
  }
  if (vOwned === 'kill' || vOwned === 'watch') {
    recommendations.push('Grow email/SMS capture on every show/order so owned channels replace paid reach.')
  }
  if (vRepeat === 'kill' || vRepeat === 'watch') {
    recommendations.push('Follow up with past buyers 72h after each event with a single-click return offer.')
  }
  if (vCac === 'kill') {
    recommendations.push(`Pause underperforming paid ad sets exceeding $${goals.targets.killCostPerNewBuyerUsd}/new buyer and rotate in top organic blend-in clip.`)
  }
  if (overallStatus === 'insufficient_data') {
    recommendations.push('Collect at least one completed event/order cycle with spend and source tags to unlock verdicts.')
  }
  const graduationReady = overallStatus === 'win' && consec >= goals.targets.graduationConsecutiveWeeks
  if (graduationReady) {
    recommendations.push(`Hit ${consec}/${goals.targets.graduationConsecutiveWeeks} consecutive target weeks — eligible to expand secondary/coming-soon budget.`)
  }

  return {
    schemaVersion: '0.1.0',
    generatedAt,
    preset: goals.preset,
    overallStatus,
    graduationReady,
    windowHours: goals.targets.commitWindowHours,
    sample: {
      showsEvaluated: Math.max(0, Math.floor(Number(metrics.showsEvaluated) || 0)),
      ordersEvaluated: Math.max(0, Math.floor(Number(metrics.ordersEvaluated) || 0)),
      paidSpendUsd: metrics.paidSpendUsd,
      newBuyers: metrics.newBuyers,
      consecutiveWeeksOnTarget: consec,
    },
    kpis,
    recommendations,
  }
}

/** Projects a WeeklyRetro + GrowthGoals into a compact `/_platform/summary` block, omitting `null` KPIs. */
export function buildGrowthSummaryBlock(goals: GrowthGoals, retro: WeeklyRetro): GrowthSummaryBlock {
  const block: GrowthSummaryBlock = {
    preset: goals.preset,
    overallStatus: retro.overallStatus,
    graduationReady: retro.graduationReady,
    showsEvaluated: retro.sample.showsEvaluated,
    weeklyCapUsd: goals.budget.weeklyCapUsd,
    comingSoonFloorWeeklyUsd: goals.budget.comingSoonFloorWeeklyUsd,
  }
  for (const k of retro.kpis) {
    if (k.actual !== null && Number.isFinite(k.actual)) {
      block[k.key] = k.actual
    }
  }
  return block
}

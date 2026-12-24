import test from 'node:test'
import assert from 'node:assert/strict'
import {
  PLAYBOOK_PRESETS,
  normalizeGrowthGoals,
  INTERVIEW_QUESTIONS,
  compilePlaybook,
  computeCommitVelocity,
  computeOwnedChannelShare,
  computeRepeatBuyerPct,
  computeCostPerNewBuyer,
  armSpendGap,
  rankNewestWindowWinners,
  buildWeeklyRetro,
  buildGrowthSummaryBlock,
} from '../src/index.ts'

test('presets and normalizeGrowthGoals enforce bounds and clean lists', () => {
  assert.ok(PLAYBOOK_PRESETS.live_events)
  assert.ok(PLAYBOOK_PRESETS.local_service)
  assert.ok(PLAYBOOK_PRESETS.saas_b2b)
  assert.ok(PLAYBOOK_PRESETS.marketplace)

  const g = normalizeGrowthGoals({
    preset: 'live_events',
    targets: { commitVelocityPct: 140, killCostPerNewBuyerUsd: -5 },
    budget: { share: 2.5, stopFillPct: 0.8, maxActiveCampaignsPerTown: 0 },
    cadence: { urgencyChannels: ['stories', 'stories', '  ', 'email'] },
    regions: { anchor: { code: '100', towns: ['Town A', 'Town A'] }, secondary: null, comingSoon: ['200'], floorAllocationOrder: ['200'] },
  })

  assert.equal(g.targets.commitVelocityPct, 100)
  assert.equal(g.targets.killCostPerNewBuyerUsd, 0.5)
  assert.equal(g.budget.share, 1)
  assert.equal(g.budget.maxActiveCampaignsPerTown, 1)
  assert.deepEqual(g.cadence.urgencyChannels, ['stories', 'email'])
  assert.deepEqual(g.regions.anchor?.towns, ['Town A'])
})

test('compilePlaybook returns 6 questions and full compiled structure', () => {
  assert.equal(INTERVIEW_QUESTIONS.length, 6)
  const compiled = compilePlaybook({
    preset: 'live_events',
    budget: { basis: 'net', share: 0.5, stopFillPct: 0.8, weeklyCapUsd: 40, perNightCapUsd: 25, maxActiveCampaignsPerTown: 2, comingSoonFloorWeeklyUsd: 25, separatePrivateBudget: true },
    regions: { anchor: { code: '100', towns: ['Core'] }, secondary: { code: '200', towns: ['Pilot'] }, comingSoon: ['300'], floorAllocationOrder: ['200', '300'] },
    now: '2026-12-24T00:00:00.000Z',
  })

  assert.equal(compiled.buckets.length, 3)
  assert.equal(compiled.campaignSlots.length, 2)
  assert.equal(compiled.postMix.find((p) => p.goal === 'urgency')?.coldEligible, false)
  assert.equal(compiled.postMix.find((p) => p.goal === 'discovery')?.coldEligible, true)
  assert.ok(compiled.guardrails.some((g) => g.includes('80%')))
})

test('Beyond-CTR metrics return strict null on zero denominators', () => {
  assert.equal(computeCommitVelocity({ committedBeforeWindow: 10, capacity: 0 }), null)
  assert.equal(computeCommitVelocity({ committedBeforeWindow: 21, capacity: 35 }), 60)

  assert.equal(computeOwnedChannelShare([]), null)
  assert.equal(computeOwnedChannelShare([
    { source: 'email' },
    { source: 'direct' },
    { utmSource: 'meta_ad' },
    { channel: 'sms' },
  ]), 75)

  assert.equal(computeRepeatBuyerPct([]), null)
  assert.equal(computeRepeatBuyerPct([
    { buyerKey: 'a', eventId: 'e1' },
    { buyerKey: 'a', eventId: 'e2' },
    { buyerKey: 'b', eventId: 'e1' },
  ]), 50)

  assert.equal(computeCostPerNewBuyer(100, 0), null)
  assert.equal(computeCostPerNewBuyer(100, 25), 4)
  assert.equal(armSpendGap([{ id: 'a', spendUsd: 10 }]), null)
  assert.equal(armSpendGap([{ id: 'a', spendUsd: 0 }, { id: 'b', spendUsd: 0 }]), null)
  const gap = armSpendGap([{ id: 'a', spendUsd: 10 }, { id: 'b', spendUsd: 25 }])
  assert.equal(gap?.imbalanced, true)
  assert.equal(gap?.gapUsd, 15)
})

test('rankNewestWindowWinners prioritizes newest-window outcomes over old posts', () => {
  const nowMs = Date.parse('2026-12-24T12:00:00Z')
  const ranked = rankNewestWindowWinners([
    { id: 'old', publishedAt: '2026-10-01T00:00:00Z', impressions: 1000, conversions: 20 },
    { id: 'low_imp', publishedAt: '2026-12-22T00:00:00Z', impressions: 10, conversions: 5 },
    { id: 'steady', publishedAt: '2026-12-20T00:00:00Z', impressions: 500, clicks: 10, saves: 2 },
    { id: 'winner', publishedAt: '2026-12-22T00:00:00Z', impressions: 400, shares: 8, saves: 6, conversions: 3 },
  ], { nowMs, windowDays: 14, minImpressions: 50 })

  assert.equal(ranked.length, 2)
  assert.equal(ranked[0].id, 'winner')
  assert.equal(ranked[1].id, 'steady')
})

test('buildWeeklyRetro and buildGrowthSummaryBlock omit null KPIs', () => {
  const goals = normalizeGrowthGoals({ preset: 'live_events' })
  const emptyRetro = buildWeeklyRetro(goals, {
    commitVelocityPct: null,
    ownedSharePct: null,
    repeatBuyerPct: null,
    costPerNewBuyerUsd: null,
    showsEvaluated: 0,
    ordersEvaluated: 0,
    paidSpendUsd: null,
    newBuyers: null,
  }, '2026-12-24T00:00:00Z')

  assert.equal(emptyRetro.overallStatus, 'insufficient_data')
  assert.equal(emptyRetro.graduationReady, false)
  const emptyBlock = buildGrowthSummaryBlock(goals, emptyRetro)
  assert.equal('commitVelocityPct' in emptyBlock, false)
  assert.equal('ownedSharePct' in emptyBlock, false)
  assert.equal('repeatBuyerPct' in emptyBlock, false)
  assert.equal('costPerNewBuyerUsd' in emptyBlock, false)

  const winRetro = buildWeeklyRetro(goals, {
    commitVelocityPct: 72,
    ownedSharePct: 48,
    repeatBuyerPct: 36,
    costPerNewBuyerUsd: 2.5,
    showsEvaluated: 4,
    ordersEvaluated: 110,
    paidSpendUsd: 50,
    newBuyers: 20,
    consecutiveWeeksOnTarget: 3,
  }, '2026-12-24T00:00:00Z')

  assert.equal(winRetro.overallStatus, 'win')
  assert.equal(winRetro.graduationReady, true)
  const winBlock = buildGrowthSummaryBlock(goals, winRetro)
  assert.equal(winBlock.commitVelocityPct, 72)
  assert.equal(winBlock.costPerNewBuyerUsd, 2.5)
})

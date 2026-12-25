import test from 'node:test'
import assert from 'node:assert/strict'
import {
  APP_GOAL_PRESETS,
  getAppGoalPreset,
  listAppGoalPresets,
  normalizeAppGoalConfig,
  computeShowSelloutVelocity,
  computePhotoboothCaptureRate,
  computeQrToTicketConversion,
  computePartnerAffiliateYield,
  computeSocialToTicketAttribution,
  evaluateAppGoal,
} from '../src/index.ts'

test('all 5 per-app beyond-CTR presets are registered with clear guardrails', () => {
  const list = listAppGoalPresets()
  assert.equal(list.length, 5)
  const expectedIds = [
    'opentix_show_sellout',
    'photobooth_capture',
    'qr_to_ticket',
    'partner_affiliate',
    'social_to_ticket',
  ]
  for (const id of expectedIds) {
    assert.ok(APP_GOAL_PRESETS[id])
    assert.equal(getAppGoalPreset(id).id, id)
    assert.ok(getAppGoalPreset(id).guardrails.length >= 2)
  }
})

test('normalizeAppGoalConfig clamps bounds safely', () => {
  const cfg = normalizeAppGoalConfig('photobooth_capture', {
    targetValue: 150,
    watchFloorValue: 120,
    minSampleSize: 0,
    windowHours: -5,
  })
  assert.equal(cfg.targetValue, 100)
  assert.equal(cfg.watchFloorValue, 100)
  assert.equal(cfg.minSampleSize, 1)
  assert.equal(cfg.windowHours, 1)
  assert.throws(() => normalizeAppGoalConfig('not_a_preset'))
})

test('per-app beyond-CTR calculators return strict null on zero denominators', () => {
  const noCap = computeShowSelloutVelocity({ ticketsSold: 10, capacity: 0, hoursRemaining: 12 })
  assert.equal(noCap.selloutVelocityPct, null)
  assert.equal(noCap.remainingTickets, null)
  assert.equal(noCap.stopPaidAds, false)

  const paced = computeShowSelloutVelocity({ ticketsSold: 84, capacity: 100, hoursRemaining: 8 })
  assert.equal(paced.selloutVelocityPct, 84)
  assert.equal(paced.remainingTickets, 16)
  assert.equal(paced.ticketsPerHourNeeded, 2)
  assert.equal(paced.stopPaidAds, true)

  assert.equal(computePhotoboothCaptureRate({ optedInGuests: 5, totalSessions: 0 }), null)
  assert.equal(computePhotoboothCaptureRate({ optedInGuests: 21, totalSessions: 50 }), 42)

  assert.equal(computeQrToTicketConversion({ ticketOrders: 3, qrScans: 0 }), null)
  assert.equal(computeQrToTicketConversion({ ticketOrders: 12, qrScans: 150 }), 8)

  const noPayout = computePartnerAffiliateYield({ affiliateRevenueUsd: 500, affiliatePayoutUsd: 0 })
  assert.equal(noPayout.netYieldRatio, null)
  assert.equal(noPayout.effectiveCommissionPct, 0)
  assert.equal(noPayout.overPayoutWarning, false)

  const healthy = computePartnerAffiliateYield({
    affiliateRevenueUsd: 1000,
    affiliatePayoutUsd: 150,
    referralOrders: 20,
    referralClicks: 200,
  })
  assert.equal(healthy.netRetainedUsd, 850)
  assert.equal(healthy.netYieldRatio, 5.67)
  assert.equal(healthy.effectiveCommissionPct, 15)
  assert.equal(healthy.referralConversionPct, 10)
  assert.equal(healthy.overPayoutWarning, false)

  const highPayout = computePartnerAffiliateYield({ affiliateRevenueUsd: 100, affiliatePayoutUsd: 35 })
  assert.equal(highPayout.overPayoutWarning, true)

  const emptySocial = computeSocialToTicketAttribution({ attributedOrders: 0, totalOrders: 0, postImpressions: 0 })
  assert.equal(emptySocial.attributedOrderSharePct, null)
  assert.equal(emptySocial.ordersPerThousandImpressions, null)
  assert.equal(emptySocial.revenuePerOrderUsd, null)

  const social = computeSocialToTicketAttribution({
    attributedOrders: 15,
    totalOrders: 50,
    attributedRevenueUsd: 450,
    postImpressions: 3000,
  })
  assert.equal(social.attributedOrderSharePct, 30)
  assert.equal(social.ordersPerThousandImpressions, 5)
  assert.equal(social.revenuePerOrderUsd, 30)
})

test('evaluateAppGoal enforces minSampleSize and win/watch/kill bands', () => {
  const small = evaluateAppGoal('qr_to_ticket', 12, 3, { minSampleSize: 10 })
  assert.equal(small.status, 'insufficient_data')

  const win = evaluateAppGoal('qr_to_ticket', 9.5, 40, { minSampleSize: 10 })
  assert.equal(win.status, 'win')

  const watch = evaluateAppGoal('qr_to_ticket', 5.0, 40, { minSampleSize: 10 })
  assert.equal(watch.status, 'watch')

  const kill = evaluateAppGoal('qr_to_ticket', 1.2, 40, { minSampleSize: 10 })
  assert.equal(kill.status, 'kill')
  assert.ok(kill.recommendation.includes('CTA'))
})

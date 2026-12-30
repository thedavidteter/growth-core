import assert from 'node:assert/strict'
import test from 'node:test'

import { evaluateSelloutPace, summarizeChannelAttribution } from '../src/index.ts'

test('evaluateSelloutPace handles sold_out, insufficient_data, linear pace, and break-even downgrade', () => {
  const soldOut = evaluateSelloutPace({ sold: 100, capacity: 100, daysOut: 3 })
  assert.equal(soldOut.status, 'sold_out')
  assert.equal(soldOut.remaining, 0)
  assert.equal(soldOut.fillPct, 100)

  const missingCap = evaluateSelloutPace({ sold: 25, capacity: null, daysOut: 10 })
  assert.equal(missingCap.status, 'insufficient_data')
  assert.equal(missingCap.fillPct, null)
  assert.equal(missingCap.requiredPerDay, null)

  const ahead = evaluateSelloutPace({ sold: 60, capacity: 100, daysOut: 14, totalLeadDays: 28 })
  assert.equal(ahead.status, 'ahead')
  assert.equal(ahead.expectedFinalSold, 120)

  const downgraded = evaluateSelloutPace({
    sold: 50,
    capacity: 100,
    daysOut: 14,
    totalLeadDays: 28,
    expectedSold: 95,
    breakEvenTickets: 100,
  })
  assert.equal(downgraded.status, 'behind')
  assert.equal(downgraded.coversBreakEven, false)
  assert.equal(downgraded.breakEvenGap, 5)

  const eventDayRisk = evaluateSelloutPace({ sold: 40, capacity: 100, daysOut: 0 })
  assert.equal(eventDayRisk.status, 'at_risk')
})

test('summarizeChannelAttribution separates owned vs paid and keeps uninstrumented revenue null', () => {
  const empty = summarizeChannelAttribution([])
  assert.equal(empty.totalOrders, 0)
  assert.equal(empty.ownedSharePct, null)
  assert.equal(empty.totalRevenueCents, null)

  const noRev = summarizeChannelAttribution([
    { source: 'newsletter', tickets: 2 },
    { source: 'meta_ads', tickets: 3 },
  ])
  assert.equal(noRev.totalOrders, 2)
  assert.equal(noRev.totalTickets, 5)
  assert.equal(noRev.ownedOrders, 1)
  assert.equal(noRev.paidOrders, 1)
  assert.equal(noRev.ownedSharePct, 50)
  assert.equal(noRev.totalRevenueCents, null)

  const withRev = summarizeChannelAttribution([
    { utmSource: 'sms', tickets: 2, revenueCents: 4000 },
    { utmSource: 'sms', tickets: 1, revenueCents: 2000 },
    { utmSource: 'fb_ads', tickets: 2, revenueCents: 4000 },
  ])
  assert.equal(withRev.topChannel, 'sms')
  assert.equal(withRev.totalRevenueCents, 10000)
  assert.equal(withRev.channels[0].revenueSharePct, 60)
  assert.equal(withRev.channels[1].kind, 'paid')
})

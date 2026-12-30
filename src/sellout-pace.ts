/**
 * sellout-pace.ts — Pure 2027 sellout pace & channel attribution engine.
 *
 * Contract: zero dependencies, strict `null` for missing/zero denominators
 * (never fabricates `0` for uninstrumented revenue, capacity, or forecasts).
 * Reuses `isPaidOrder` and `computeOwnedChannelShare` from `./metrics.ts` so
 * paid vs. owned classification has a single source of truth.
 */

import {
  DEFAULT_PAID_AD_TAGS,
  computeOwnedChannelShare,
  isPaidOrder,
  type OwnedChannelOrder,
} from './metrics.ts'

const round1 = (n: number): number => Math.round(n * 10) / 10
const round2 = (n: number): number => Math.round(n * 100) / 100

export type SelloutPaceStatus =
  | 'sold_out'
  | 'ahead'
  | 'on_pace'
  | 'behind'
  | 'at_risk'
  | 'insufficient_data'

export interface SelloutPaceInput {
  /** Tickets/seats currently sold or committed. */
  sold: number
  /** Room/event capacity. Strict null/<=0 yields `insufficient_data` for fill metrics. */
  capacity: number | null
  /** Days remaining until the event (0 = event day, negative = past). */
  daysOut: number | null
  /** Typical on-sale lead window in days used when no learned forecast is supplied. */
  totalLeadDays?: number
  /** Optional learned forecast from `/api/v1/_producer/forecast`. */
  expectedSold?: number | null
  /** Optional ticket count required to cover event costs. */
  breakEvenTickets?: number | null
}

export interface SelloutPaceResult {
  status: SelloutPaceStatus
  label: string
  sold: number
  capacity: number | null
  remaining: number | null
  fillPct: number | null
  expectedFinalSold: number | null
  expectedFillPct: number | null
  requiredPerDay: number | null
  targetSoldNow: number | null
  deltaVsTarget: number | null
  coversBreakEven: boolean | null
  breakEvenGap: number | null
  why: string
}

const STATUS_LABELS: Record<SelloutPaceStatus, string> = {
  sold_out: 'SOLD OUT',
  ahead: 'AHEAD OF PACE',
  on_pace: 'ON PACE',
  behind: 'BEHIND PACE',
  at_risk: 'AT RISK',
  insufficient_data: 'NEEDS DATA',
}

function finiteOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

/**
 * Evaluate how an upcoming event is pacing toward sellout and break-even.
 * Uses the learned `expectedSold` projection when available; otherwise falls
 * back to a simple elapsed lead-window projection when `daysOut` is finite.
 */
export function evaluateSelloutPace(input: SelloutPaceInput): SelloutPaceResult {
  const soldRaw = finiteOrNull(input?.sold)
  const sold = soldRaw !== null ? Math.max(0, Math.round(soldRaw)) : 0

  const capRaw = finiteOrNull(input?.capacity)
  const capacity = capRaw !== null && capRaw > 0 ? Math.round(capRaw) : null

  const daysRaw = finiteOrNull(input?.daysOut)
  const daysOut = daysRaw !== null ? Math.round(daysRaw) : null

  const leadRaw = finiteOrNull(input?.totalLeadDays)
  const totalLeadDays = leadRaw !== null && leadRaw > 0 ? Math.max(1, leadRaw) : 28

  const forecastRaw = finiteOrNull(input?.expectedSold)
  const learnedExpected = forecastRaw !== null && forecastRaw >= 0 ? Math.round(forecastRaw) : null

  const beRaw = finiteOrNull(input?.breakEvenTickets)
  const breakEvenTickets = beRaw !== null && beRaw > 0 ? Math.ceil(beRaw) : null

  const remaining = capacity !== null ? Math.max(0, capacity - sold) : null
  const fillPct = capacity !== null ? round1((sold / capacity) * 100) : null

  let expectedFinalSold: number | null = learnedExpected
  let targetSoldNow: number | null = null
  let deltaVsTarget: number | null = null
  let basis = learnedExpected !== null ? 'learned forecast' : ''

  if (capacity !== null && daysOut !== null) {
    const clampedDays = Math.max(0, Math.min(totalLeadDays, daysOut))
    const elapsedFraction = (totalLeadDays - clampedDays) / totalLeadDays
    targetSoldNow = Math.round(capacity * elapsedFraction)
    deltaVsTarget = sold - targetSoldNow

    if (expectedFinalSold === null) {
      if (daysOut <= 0) {
        expectedFinalSold = sold
        basis = 'event-day actuals'
      } else if (elapsedFraction >= 0.15 && sold > 0) {
        expectedFinalSold = Math.max(sold, Math.round(sold / elapsedFraction))
        basis = `${totalLeadDays}-day linear pace`
      }
    }
  } else if (expectedFinalSold === null && daysOut !== null && daysOut <= 0) {
    expectedFinalSold = sold
    basis = 'event-day actuals'
  }

  const expectedFillPct =
    capacity !== null && expectedFinalSold !== null
      ? round1((expectedFinalSold / capacity) * 100)
      : null

  const requiredPerDay =
    remaining !== null && daysOut !== null
      ? remaining === 0
        ? 0
        : round2(remaining / Math.max(1, daysOut))
      : null

  const referenceForBreakEven = expectedFinalSold !== null ? expectedFinalSold : sold
  const coversBreakEven =
    breakEvenTickets !== null && (expectedFinalSold !== null || (daysOut !== null && daysOut <= 0) || sold >= breakEvenTickets)
      ? referenceForBreakEven >= breakEvenTickets
      : null
  const breakEvenGap =
    breakEvenTickets !== null && (expectedFinalSold !== null || (daysOut !== null && daysOut <= 0) || sold >= breakEvenTickets)
      ? breakEvenTickets - referenceForBreakEven
      : null

  let status: SelloutPaceStatus = 'insufficient_data'
  let why = 'Missing capacity or historical pace data.'

  if (capacity !== null && sold >= capacity) {
    status = 'sold_out'
    why = `Sold ${sold} of ${capacity} seats.`
  } else if (capacity === null) {
    status = 'insufficient_data'
    why = 'Set a room capacity to evaluate sellout pace.'
  } else if (daysOut !== null && daysOut <= 0) {
    const pct = fillPct ?? 0
    if (pct >= 90) {
      status = 'on_pace'
      why = `Event day at ${pct}% capacity (${sold}/${capacity}).`
    } else if (pct >= 70) {
      status = 'behind'
      why = `Event day at ${pct}% capacity (${remaining} open).`
    } else {
      status = 'at_risk'
      why = `Event day at ${pct}% capacity (${remaining} open).`
    }
  } else if (expectedFillPct === null) {
    status = 'insufficient_data'
    why = 'Not enough elapsed lead window or past event data to project final sales.'
  } else {
    if (expectedFillPct >= 105) {
      status = 'ahead'
      why = `Projected ${expectedFinalSold}/${capacity} (${expectedFillPct}%) via ${basis}.`
    } else if (expectedFillPct >= 90) {
      status = 'on_pace'
      why = `Projected ${expectedFinalSold}/${capacity} (${expectedFillPct}%) via ${basis}.`
    } else if (expectedFillPct >= 65) {
      status = 'behind'
      why = `Projected ${expectedFinalSold}/${capacity} (${expectedFillPct}%) via ${basis}.`
    } else {
      status = 'at_risk'
      why = `Projected ${expectedFinalSold}/${capacity} (${expectedFillPct}%) via ${basis}.`
    }

    if (coversBreakEven === false && (status === 'ahead' || status === 'on_pace')) {
      status = 'behind'
      why += ` Still ${breakEvenGap} ticket${breakEvenGap === 1 ? '' : 's'} short of break-even.`
    }
  }

  return {
    status,
    label: STATUS_LABELS[status],
    sold,
    capacity,
    remaining,
    fillPct,
    expectedFinalSold,
    expectedFillPct,
    requiredPerDay,
    targetSoldNow,
    deltaVsTarget,
    coversBreakEven,
    breakEvenGap,
    why,
  }
}

export interface ChannelOrderRecord extends OwnedChannelOrder {
  utmCampaign?: string | null
  /** Ticket/seat count represented by this order. Defaults to 1 when omitted. */
  tickets?: number | null
  /** Order revenue in minor units (cents). Omitted/null stays uninstrumented. */
  revenueCents?: number | null
}

export interface ChannelBucket {
  channel: string
  kind: 'owned' | 'paid'
  orders: number
  tickets: number
  revenueCents: number | null
  orderSharePct: number
  ticketSharePct: number
  revenueSharePct: number | null
}

export interface ChannelAttributionSummary {
  totalOrders: number
  totalTickets: number
  totalRevenueCents: number | null
  ownedOrders: number
  paidOrders: number
  ownedSharePct: number | null
  paidSharePct: number | null
  topChannel: string | null
  channels: ChannelBucket[]
}

function normalizeChannelName(order: ChannelOrderRecord): string {
  const candidates = [order.utmSource, order.source, order.channel, order.tag]
  for (const raw of candidates) {
    const clean = String(raw ?? '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, '-')
      .replace(/^-+|-+$/g, '')
    if (clean) return clean.slice(0, 64)
  }
  return 'unattributed'
}

/**
 * Summarize attributed orders by channel, separating owned vs. paid acquisition.
 * Returns `null` shares/revenues when denominators or revenue fields are absent.
 */
export function summarizeChannelAttribution(
  orders: readonly ChannelOrderRecord[],
  paidTags: readonly string[] = DEFAULT_PAID_AD_TAGS,
): ChannelAttributionSummary {
  if (!Array.isArray(orders) || orders.length === 0) {
    return {
      totalOrders: 0,
      totalTickets: 0,
      totalRevenueCents: null,
      ownedOrders: 0,
      paidOrders: 0,
      ownedSharePct: null,
      paidSharePct: null,
      topChannel: null,
      channels: [],
    }
  }

  interface MutableBucket {
    channel: string
    paidCount: number
    ownedCount: number
    orders: number
    tickets: number
    revenueCents: number
    hasRevenue: boolean
  }

  const buckets = new Map<string, MutableBucket>()
  let totalOrders = 0
  let totalTickets = 0
  let totalRevenueCents = 0
  let anyRevenue = false
  let ownedOrders = 0
  let paidOrders = 0

  for (const order of orders) {
    if (!order || typeof order !== 'object') continue
    const channel = normalizeChannelName(order)
    const paid = isPaidOrder(order, paidTags)
    const ticketsRaw = finiteOrNull(order.tickets)
    const tickets = ticketsRaw !== null && ticketsRaw > 0 ? Math.round(ticketsRaw) : 1
    const revRaw = finiteOrNull(order.revenueCents)
    const hasRev = revRaw !== null && revRaw >= 0

    let b = buckets.get(channel)
    if (!b) {
      b = {
        channel,
        paidCount: 0,
        ownedCount: 0,
        orders: 0,
        tickets: 0,
        revenueCents: 0,
        hasRevenue: false,
      }
      buckets.set(channel, b)
    }

    b.orders += 1
    b.tickets += tickets
    if (paid) {
      b.paidCount += 1
      paidOrders += 1
    } else {
      b.ownedCount += 1
      ownedOrders += 1
    }
    if (hasRev) {
      b.revenueCents += Math.round(revRaw)
      b.hasRevenue = true
      totalRevenueCents += Math.round(revRaw)
      anyRevenue = true
    }

    totalOrders += 1
    totalTickets += tickets
  }

  const ownedSharePct = computeOwnedChannelShare(
    orders.filter((o): o is ChannelOrderRecord => !!o && typeof o === 'object'),
    paidTags,
  )
  const paidSharePct = ownedSharePct !== null ? round1(100 - ownedSharePct) : null

  const channels: ChannelBucket[] = [...buckets.values()].map((b) => ({
    channel: b.channel,
    kind: b.paidCount > b.ownedCount ? 'paid' : 'owned',
    orders: b.orders,
    tickets: b.tickets,
    revenueCents: b.hasRevenue ? b.revenueCents : null,
    orderSharePct: totalOrders > 0 ? round1((b.orders / totalOrders) * 100) : 0,
    ticketSharePct: totalTickets > 0 ? round1((b.tickets / totalTickets) * 100) : 0,
    revenueSharePct:
      anyRevenue && totalRevenueCents > 0 && b.hasRevenue
        ? round1((b.revenueCents / totalRevenueCents) * 100)
        : null,
  }))

  channels.sort((a, b) => {
    if (b.orders !== a.orders) return b.orders - a.orders
    if (b.tickets !== a.tickets) return b.tickets - a.tickets
    return a.channel.localeCompare(b.channel)
  })

  return {
    totalOrders,
    totalTickets,
    totalRevenueCents: anyRevenue ? totalRevenueCents : null,
    ownedOrders,
    paidOrders,
    ownedSharePct,
    paidSharePct,
    topChannel: channels.length > 0 ? channels[0].channel : null,
    channels,
  }
}

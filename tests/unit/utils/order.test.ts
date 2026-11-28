import { describe, expect, it } from 'vitest'

import {
  formatOrderDate,
  getOrderItemCount,
  getOrderStatusKey,
} from '~/utils/order'

describe('getOrderStatusKey', () => {
  const key = (status: string, fulfillment_status: string) =>
    getOrderStatusKey({ status, fulfillment_status } as never)

  it.each([
    ['pending', 'not_fulfilled', 'processing'],
    ['pending', 'partially_fulfilled', 'partiallyFulfilled'],
    ['pending', 'fulfilled', 'fulfilled'],
    ['pending', 'partially_shipped', 'partiallyShipped'],
    ['pending', 'shipped', 'shipped'],
    ['pending', 'partially_delivered', 'partiallyDelivered'],
    ['completed', 'delivered', 'delivered'],
    ['requires_action', 'not_fulfilled', 'requiresAction'],
  ])('%s + %s is %s', (status, fulfillment, expected) => {
    expect(key(status, fulfillment)).toBe(expected)
  })

  it('reads a canceled order as canceled whatever else it is', () => {
    expect(key('canceled', 'shipped')).toBe('canceled')
    expect(key('pending', 'canceled')).toBe('canceled')
  })

  it('reads a status Medusa adds later as processing', () => {
    expect(key('pending', 'returned')).toBe('processing')
    expect(key('on_hold', 'not_fulfilled')).toBe('processing')
  })
})

describe('getOrderItemCount', () => {
  it('adds the quantities, not the lines', () => {
    expect(
      getOrderItemCount({ items: [{ quantity: 2 }, { quantity: 1 }] } as never),
    ).toBe(3)
  })

  it('is 0 without items', () => {
    expect(getOrderItemCount({ items: null })).toBe(0)
    expect(getOrderItemCount({})).toBe(0)
  })
})

describe('formatOrderDate', () => {
  it("prints the shop's day, not the server's (an order just before midnight UTC)", () => {
    // 23:30 UTC on 20 November is already 21 November in Poland
    expect(formatOrderDate('2026-11-20T23:30:00.000Z', 'en')).toBe(
      'November 21, 2026',
    )
  })

  it('follows the locale', () => {
    expect(formatOrderDate('2026-11-20T12:00:00.000Z', 'pl')).toBe(
      '20 listopada 2026',
    )
  })
})

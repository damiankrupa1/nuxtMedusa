import { describe, expect, it } from 'vitest'

import {
  CUSTOMER_ORDERS_DEFAULT_LIMIT,
  CUSTOMER_ORDERS_MAX_LIMIT,
  customerOrderParamsSchema,
  customerOrdersQuerySchema,
  medusaCompleteCartResponseSchema,
  medusaCustomerOrderListResponseSchema,
} from '~/types/order'
import {
  medusaCompletedCartResponse,
  medusaFailedCartCompletionResponse,
  medusaOrderListResponse,
} from '~~/tests/fixtures/medusa'

// The narrow schema of Medusa's order list (#84, #123): what the account's
// list and order page read, loose, so a field Medusa adds passes

const [order] = medusaOrderListResponse.orders

const withOrder = (change: Record<string, unknown>) => ({
  ...medusaOrderListResponse,
  orders: [{ ...order, ...change }],
})

const issuesOf = (answer: unknown) =>
  medusaCustomerOrderListResponseSchema
    .safeParse(answer)
    .error?.issues.map(({ path, code }) => [path.join('.'), code])

describe('medusaCustomerOrderListResponseSchema', () => {
  it("accepts Medusa's recorded order list", () => {
    expect(
      medusaCustomerOrderListResponseSchema.safeParse(medusaOrderListResponse)
        .success,
    ).toBe(true)
  })

  it('accepts fields Medusa adds, on an order, an item and the answer', () => {
    const answer = {
      ...medusaOrderListResponse,
      added: true,
      orders: [
        {
          ...order,
          region_id: 'reg_1',
          items: [{ ...order!.items[0], added: true }],
        },
      ],
    }

    expect(medusaCustomerOrderListResponseSchema.parse(answer)).toEqual(answer)
  })

  it('accepts an order with no items and a status Medusa adds later', () => {
    expect(
      issuesOf(withOrder({ items: null, fulfillment_status: 'returned' })),
    ).toBe(undefined)
  })

  it.each(['id', 'display_id', 'created_at', 'currency_code', 'total'])(
    'rejects an order without %s',
    (field) => {
      const { [field]: _removed, ...rest } = order as Record<string, unknown>
      const answer = { ...medusaOrderListResponse, orders: [rest] }

      expect(issuesOf(answer)).toEqual([[`orders.0.${field}`, 'invalid_type']])
    },
  )

  it('rejects a field of the wrong type', () => {
    expect(issuesOf(withOrder({ total: '199' }))).toEqual([
      ['orders.0.total', 'invalid_type'],
    ])
    expect(
      issuesOf(
        withOrder({ items: [{ id: 'x', title: 'a', thumbnail: null }] }),
      ),
    ).toEqual([['orders.0.items.0.quantity', 'invalid_type']])
  })

  it('rejects an answer that is not a page', () => {
    expect(issuesOf({ orders: [] })).toEqual([
      ['count', 'invalid_type'],
      ['offset', 'invalid_type'],
      ['limit', 'invalid_type'],
    ])
  })
})

describe('customerOrdersQuerySchema', () => {
  it('defaults to the first page', () => {
    expect(customerOrdersQuerySchema.parse({})).toEqual({
      limit: CUSTOMER_ORDERS_DEFAULT_LIMIT,
      offset: 0,
    })
  })

  it('reads the numbers a query string carries', () => {
    expect(
      customerOrdersQuerySchema.parse({ limit: '20', offset: '40' }),
    ).toEqual({ limit: 20, offset: 40 })
  })

  it('drops what is not whitelisted', () => {
    expect(
      customerOrdersQuerySchema.parse({
        limit: '5',
        fields: '*customer',
        id: 'order_other',
        customer_id: 'cus_other',
      }),
    ).toEqual({ limit: 5, offset: 0 })
  })

  it.each([
    { limit: '0' },
    { limit: String(CUSTOMER_ORDERS_MAX_LIMIT + 1) },
    { limit: '1.5' },
    { offset: '-1' },
    { offset: 'abc' },
  ])('refuses %o', (query) => {
    expect(customerOrdersQuerySchema.safeParse(query).success).toBe(false)
  })
})

describe('customerOrderParamsSchema', () => {
  it('accepts an order id', () => {
    expect(
      customerOrderParamsSchema.parse({ orderId: 'order_01KDEMO0001' }),
    ).toEqual({ orderId: 'order_01KDEMO0001' })
  })

  it.each(['', 'cart_01K', 'order_', 'order_1/../me', 'order_1?x=y'])(
    'refuses %j',
    (orderId) => {
      expect(customerOrderParamsSchema.safeParse({ orderId }).success).toBe(
        false,
      )
    },
  )
})

describe('medusaCompleteCartResponseSchema', () => {
  const schema = medusaCompleteCartResponseSchema
  const completed = medusaCompletedCartResponse
  const failed = medusaFailedCartCompletionResponse

  const issuesOfCompletion = (answer: unknown) =>
    schema
      .safeParse(answer)
      .error?.issues.map(({ path, code }) => [path.join('.'), code])

  it.each([
    ['a placed order', completed],
    ['a refused payment', failed],
  ])('accepts the sample answer for %s', (_case, answer) => {
    expect(schema.safeParse(answer).success).toBe(true)
  })

  it('accepts fields Medusa adds, on the order, the error and the answer', () => {
    const order = {
      ...completed,
      added: true,
      order: { ...completed.order, added: true },
    }
    const cart = { ...failed, added: true, error: { ...failed.error, x: 1 } }

    expect(schema.parse(order)).toEqual(order)
    expect(schema.parse(cart)).toEqual(cart)
  })

  it('refuses a placed order without its id, and a refusal without its error', () => {
    expect(issuesOfCompletion({ type: 'order', order: {} })).toEqual([
      ['order.id', 'invalid_type'],
    ])
    expect(issuesOfCompletion({ type: 'order' })).toEqual([
      ['order', 'invalid_type'],
    ])
    expect(issuesOfCompletion({ type: 'cart', cart: failed.cart })).toEqual([
      ['error', 'invalid_type'],
    ])
    expect(
      issuesOfCompletion({ ...failed, error: { type: failed.error.type } }),
    ).toEqual([['error.message', 'invalid_type']])
  })

  it('refuses an answer that is neither, or fields of the wrong type', () => {
    expect(issuesOfCompletion({ order: completed.order })).toEqual([
      ['type', 'invalid_union'],
    ])
    expect(
      issuesOfCompletion({ type: 'pending', order: completed.order }),
    ).toEqual([['type', 'invalid_union']])
    expect(issuesOfCompletion({ type: 'order', order: { id: 1 } })).toEqual([
      ['order.id', 'invalid_type'],
    ])
    expect(
      issuesOfCompletion({ ...failed, error: { ...failed.error, type: 1 } }),
    ).toEqual([['error.type', 'invalid_type']])
  })
})

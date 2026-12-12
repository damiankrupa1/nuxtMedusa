// @vitest-environment node
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type Medusa from '@medusajs/js-sdk'
import type { EventHandler, H3Event } from 'h3'
import { createError, isError } from 'h3'
import { FetchError } from '@medusajs/js-sdk'
import { defineWrappedResponseHandler } from '~~/server/utils/handler'
import { serverMedusaClient } from '~~/server/utils/medusa'
import { medusaOrderListResponse } from '~~/tests/fixtures/medusa'

vi.mock('~~/server/utils/medusa', () => ({ serverMedusaClient: vi.fn() }))

// The orders of the signed-in customer (#123): GET /api/customers/orders and
// GET /api/customers/orders/<orderId>. The Medusa SDK client is faked; the
// handlers, the wrapper and the customer repository are the real ones.

const getCookie = vi.fn()
const getQuery = vi.fn()
const getRouterParams = vi.fn()
const list = vi.fn()
const medusa = { store: { order: { list } } }
const event = {} as H3Event

Object.assign(globalThis, {
  createError,
  isError,
  defineEventHandler: (handler: unknown) => handler,
  defineWrappedResponseHandler,
  getCookie,
  getQuery,
  getRouterParams,
})

const [order] = medusaOrderListResponse.orders
const bearer = { Authorization: 'Bearer test-token' }

let listHandler: EventHandler
let detailsHandler: EventHandler

beforeAll(async () => {
  listHandler = (await import('~~/server/api/customers/orders/index.get'))
    .default
  detailsHandler = (
    await import('~~/server/api/customers/orders/[orderId].get')
  ).default
})

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(serverMedusaClient).mockReturnValue(medusa as unknown as Medusa)
  getCookie.mockReturnValue(undefined)
  getQuery.mockReturnValue({})
  getRouterParams.mockReturnValue({ orderId: order!.id })
  list.mockResolvedValue(medusaOrderListResponse)
})

describe('GET /api/customers/orders', () => {
  it('is a 401 without a session and asks neither the query nor Medusa', async () => {
    await expect(listHandler(event)).rejects.toMatchObject({
      statusCode: 401,
      message: 'Unauthorized',
    })
    expect(getQuery).not.toHaveBeenCalled()
    expect(serverMedusaClient).not.toHaveBeenCalled()
    expect(list).not.toHaveBeenCalled()
  })

  it("asks Medusa for the first page, newest first, with the customer's token", async () => {
    getCookie.mockReturnValue('test-token')

    await expect(listHandler(event)).resolves.toEqual(medusaOrderListResponse)
    expect(list).toHaveBeenCalledWith(
      { limit: 10, offset: 0, order: '-created_at' },
      bearer,
    )
  })

  it('passes the page on and drops what is not whitelisted', async () => {
    getCookie.mockReturnValue('test-token')
    getQuery.mockReturnValue({
      limit: '5',
      offset: '10',
      fields: '*customer',
      customer_id: 'cus_other',
    })

    await listHandler(event)

    expect(list).toHaveBeenCalledWith(
      { limit: 5, offset: 10, order: '-created_at' },
      bearer,
    )
  })

  it('is a 400 for a query it refuses, before Medusa is asked', async () => {
    getCookie.mockReturnValue('test-token')
    getQuery.mockReturnValue({ limit: '500' })

    await expect(listHandler(event)).rejects.toMatchObject({
      statusCode: 400,
      message: 'Invalid request query',
    })
    expect(list).not.toHaveBeenCalled()
  })

  it('is a 500 when the answer is not an order page, never a half list', async () => {
    getCookie.mockReturnValue('test-token')
    list.mockResolvedValue({ orders: [{ id: 'order_1' }], count: 1 })

    await expect(listHandler(event)).rejects.toMatchObject({
      statusCode: 500,
      message: 'Unexpected order list response from Medusa',
    })
  })

  it("keeps Medusa's status when it refuses the token", async () => {
    getCookie.mockReturnValue('test-token')
    list.mockRejectedValue(
      new FetchError('Unauthorized', 'Unauthorized', 401 as never),
    )

    await expect(listHandler(event)).rejects.toMatchObject({ statusCode: 401 })
  })
})

describe('GET /api/customers/orders/<orderId>', () => {
  it('is a 401 without a session and makes no Medusa request', async () => {
    await expect(detailsHandler(event)).rejects.toMatchObject({
      statusCode: 401,
    })
    expect(serverMedusaClient).not.toHaveBeenCalled()
  })

  it("looks the order up in the customer's own list, by id", async () => {
    getCookie.mockReturnValue('test-token')

    await expect(detailsHandler(event)).resolves.toEqual({ order })
    expect(list).toHaveBeenCalledWith(
      {
        id: order!.id,
        limit: 1,
        fields: expect.stringContaining('*shipping_address'),
      },
      bearer,
    )
  })

  it('is a 404 when the customer has no such order', async () => {
    getCookie.mockReturnValue('test-token')
    list.mockResolvedValue({ orders: [], count: 0, offset: 0, limit: 1 })

    await expect(detailsHandler(event)).rejects.toMatchObject({
      statusCode: 404,
      message: 'Order not found',
    })
  })

  it('is a 404 when Medusa answers a different order than the one asked', async () => {
    getCookie.mockReturnValue('test-token')
    getRouterParams.mockReturnValue({ orderId: 'order_01KOTHER' })

    await expect(detailsHandler(event)).rejects.toMatchObject({
      statusCode: 404,
    })
  })

  it('is a 400 for an id that is not an order id, before Medusa is asked', async () => {
    getCookie.mockReturnValue('test-token')
    getRouterParams.mockReturnValue({ orderId: 'cart_01K' })

    await expect(detailsHandler(event)).rejects.toMatchObject({
      statusCode: 400,
      message: 'Invalid request route params',
    })
    expect(list).not.toHaveBeenCalled()
  })
})

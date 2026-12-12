import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StoreCart } from '@medusajs/types'

import { cartRepository } from '~/repository/cart.repository'
import { paymentRepository } from '~/repository/payment.repository'
import {
  medusaCompletedCartResponse,
  medusaFailedCartCompletionResponse,
  medusaPaymentCollectionResponse,
  medusaPaymentProviderListResponse,
  medusaStripePaymentCollectionResponse,
} from '~~/tests/fixtures/medusa'

// The payment and cart completion answers are checked in the repositories
// with the hard policy (#84): a wrong shape is thrown and reported once, by
// apiRepository().request(), without anything Medusa sent

const client = vi.hoisted(() => ({
  store: {
    payment: {
      listPaymentProviders: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
      initiatePaymentSession: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
    },
    cart: {
      complete: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
    },
  },
}))

vi.mock('~/composables/medusa', () => ({ useMedusaClient: () => client }))

const captureError = vi.fn()
const cart = { id: 'cart_1' } as StoreCart
const stripeSession =
  medusaStripePaymentCollectionResponse.payment_collection.payment_sessions[0]!
const secret = stripeSession.data.client_secret

// A Stripe session whose PaymentIntent has no id: still carries the secret,
// which must not reach the report
const stripeWithoutId = {
  payment_collection: {
    ...medusaStripePaymentCollectionResponse.payment_collection,
    payment_sessions: [
      { ...stripeSession, data: { client_secret: secret, id: null } },
    ],
  },
}

beforeEach(() => {
  vi.clearAllMocks()
  Object.assign(globalThis, { captureError })
})

function expectReportedOnce(label: string) {
  expect(captureError).toHaveBeenCalledTimes(1)
  const [error, context] = captureError.mock.calls[0]!
  expect(error).toBeInstanceOf(Error)
  expect((error as Error).message).toBe(
    `Unexpected ${label} response from Medusa`,
  )
  expect(context).toEqual({ source: 'medusa', type: 'invalid_response' })
  return error as Error
}

describe('paymentRepository()', () => {
  it('returns the providers answer that matches', async () => {
    client.store.payment.listPaymentProviders.mockResolvedValue(
      medusaPaymentProviderListResponse,
    )

    await expect(
      paymentRepository().listPaymentProviders({ region_id: 'reg_1' }),
    ).resolves.toBe(medusaPaymentProviderListResponse)
    expect(captureError).not.toHaveBeenCalled()
  })

  it('throws and reports a providers answer without its list', async () => {
    client.store.payment.listPaymentProviders.mockResolvedValue({ count: 0 })

    await expect(
      paymentRepository().listPaymentProviders({ region_id: 'reg_1' }),
    ).rejects.toThrow('Unexpected payment providers response from Medusa')
    expectReportedOnce('payment providers')
  })

  it.each([
    ['manual', medusaPaymentCollectionResponse],
    ['Stripe card', medusaStripePaymentCollectionResponse],
  ])(
    'returns the %s payment collection that matches',
    async (_provider, answer) => {
      client.store.payment.initiatePaymentSession.mockResolvedValue(answer)

      await expect(
        paymentRepository().initiatePaymentSession(cart, 'pp_system_default'),
      ).resolves.toBe(answer.payment_collection)
      expect(captureError).not.toHaveBeenCalled()
    },
  )

  it('throws and reports a Stripe session it could not pay with, without its secret', async () => {
    client.store.payment.initiatePaymentSession.mockResolvedValue(
      stripeWithoutId,
    )

    await expect(
      paymentRepository().initiatePaymentSession(cart, 'pp_stripe_stripe'),
    ).rejects.toThrow('Unexpected payment collection response from Medusa')

    const error = expectReportedOnce('payment collection')
    const reported = JSON.stringify([
      error.message,
      String(error.cause),
      captureError.mock.calls[0]![1],
    ])
    expect(reported).toContain('payment_sessions')
    expect(reported).not.toContain(secret)
  })

  it('reports a failed call once, as before, without checking anything', async () => {
    const failure = new Error('Medusa is down')
    client.store.payment.initiatePaymentSession.mockRejectedValue(failure)

    await expect(
      paymentRepository().initiatePaymentSession(cart, 'pp_stripe_stripe'),
    ).rejects.toBe(failure)
    expect(captureError).toHaveBeenCalledTimes(1)
    expect(captureError).toHaveBeenCalledWith(failure, { source: 'medusa' })
  })
})

describe('cartRepository().completeOrder()', () => {
  it.each([
    ['a placed order', medusaCompletedCartResponse],
    ['a refused payment', medusaFailedCartCompletionResponse],
  ])('returns the answer for %s', async (_case, answer) => {
    client.store.cart.complete.mockResolvedValue(answer)

    await expect(cartRepository().completeOrder('cart_1')).resolves.toBe(answer)
    expect(client.store.cart.complete).toHaveBeenCalledWith('cart_1')
    expect(captureError).not.toHaveBeenCalled()
  })

  it('throws and reports an answer that is neither, never guessing', async () => {
    client.store.cart.complete.mockResolvedValue({
      type: 'order',
      order: { display_id: 13 },
    })

    await expect(cartRepository().completeOrder('cart_1')).rejects.toThrow(
      'Unexpected cart completion response from Medusa',
    )
    expectReportedOnce('cart completion')
  })
})

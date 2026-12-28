import { describe, expect, it } from 'vitest'

import {
  medusaPaymentCollectionResponseSchema,
  medusaPaymentProviderListResponseSchema,
} from '~/types/payment'
import {
  medusaPaymentCollectionResponse,
  medusaPaymentProviderListResponse,
  medusaStripePaymentCollectionResponse,
} from '~~/tests/fixtures/medusa'

// The narrow schemas of Medusa's payment answers (#84): what the payment and
// review steps read, loose, so a field Medusa adds passes

const issuesOf = (
  schema:
    | typeof medusaPaymentProviderListResponseSchema
    | typeof medusaPaymentCollectionResponseSchema,
  answer: unknown,
) =>
  schema
    .safeParse(answer)
    .error?.issues.map(({ path, code }) => [path.join('.'), code])

describe('medusaPaymentProviderListResponseSchema', () => {
  const schema = medusaPaymentProviderListResponseSchema
  const [provider] = medusaPaymentProviderListResponse.payment_providers

  it('accepts the sample providers answer', () => {
    expect(schema.safeParse(medusaPaymentProviderListResponse).success).toBe(
      true,
    )
  })

  it('accepts fields Medusa adds, on a provider and the answer', () => {
    const answer = {
      ...medusaPaymentProviderListResponse,
      added: true,
      payment_providers: [{ ...provider, added: true }],
    }

    expect(schema.parse(answer)).toEqual(answer)
  })

  it('accepts a region without providers', () => {
    expect(issuesOf(schema, { payment_providers: [] })).toBe(undefined)
  })

  it('refuses a provider without its id, or an answer without the list', () => {
    expect(
      issuesOf(schema, { payment_providers: [{ is_enabled: true }] }),
    ).toEqual([['payment_providers.0.id', 'invalid_type']])
    expect(issuesOf(schema, { count: 0 })).toEqual([
      ['payment_providers', 'invalid_type'],
    ])
  })

  it('refuses an id of the wrong type or empty', () => {
    expect(issuesOf(schema, { payment_providers: [{ id: 1 }] })).toEqual([
      ['payment_providers.0.id', 'invalid_type'],
    ])
    expect(issuesOf(schema, { payment_providers: [{ id: '' }] })).toEqual([
      ['payment_providers.0.id', 'too_small'],
    ])
  })
})

describe('medusaPaymentCollectionResponseSchema', () => {
  const schema = medusaPaymentCollectionResponseSchema
  const { payment_collection: collection } = medusaPaymentCollectionResponse
  const [session] = collection.payment_sessions
  const [stripeSession] =
    medusaStripePaymentCollectionResponse.payment_collection.payment_sessions

  const withSession = (change: Record<string, unknown>) => ({
    payment_collection: {
      ...collection,
      payment_sessions: [{ ...session, ...change }],
    },
  })

  const withStripeData = (change: Record<string, unknown>) =>
    withSession({
      provider_id: stripeSession!.provider_id,
      data: { ...stripeSession!.data, ...change },
    })

  it.each([
    ['manual', medusaPaymentCollectionResponse],
    ['Stripe card', medusaStripePaymentCollectionResponse],
  ])('accepts the sample %s payment collection', (_provider, answer) => {
    expect(schema.safeParse(answer).success).toBe(true)
  })

  it('accepts fields Medusa adds, on a session, its data, the collection and the answer', () => {
    const answer = {
      added: true,
      payment_collection: {
        ...collection,
        added: true,
        payment_sessions: [
          { ...stripeSession, added: true, data: { ...stripeSession!.data } },
        ],
      },
    }

    expect(schema.parse(answer)).toEqual(answer)
  })

  it('accepts a status Medusa adds later and free data for other providers', () => {
    expect(issuesOf(schema, withSession({ status: 'requires_review' }))).toBe(
      undefined,
    )
    expect(
      issuesOf(
        schema,
        withSession({ provider_id: 'pp_paypal_paypal', data: { x: 1 } }),
      ),
    ).toBe(undefined)
  })

  it.each(['provider_id', 'status', 'data'])(
    'refuses a session without its %s',
    (field) => {
      const { [field]: _removed, ...rest } = session as Record<string, unknown>
      const answer = {
        payment_collection: { ...collection, payment_sessions: [rest] },
      }

      expect(issuesOf(schema, answer)).toEqual([
        [`payment_collection.payment_sessions.0.${field}`, 'invalid_type'],
      ])
    },
  )

  it('refuses a collection without a session', () => {
    expect(
      issuesOf(schema, {
        payment_collection: { ...collection, payment_sessions: [] },
      }),
    ).toEqual([['payment_collection.payment_sessions', 'too_small']])
    const { payment_sessions: _sessions, ...withoutSessions } = collection
    expect(issuesOf(schema, { payment_collection: withoutSessions })).toEqual([
      ['payment_collection.payment_sessions', 'invalid_type'],
    ])
  })

  it.each([
    ['pp_stripe_stripe', 'client_secret'],
    ['pp_stripe-blik_stripe', 'client_secret'],
    ['pp_stripe-przelewy24_stripe', 'id'],
  ])('refuses a %s session whose data has no %s', (providerId, field) => {
    const { [field]: _removed, ...data } = stripeSession!.data as Record<
      string,
      unknown
    >

    expect(
      issuesOf(schema, withSession({ provider_id: providerId, data })),
    ).toEqual([
      [`payment_collection.payment_sessions.0.data.${field}`, 'custom'],
    ])
  })

  it('refuses fields of the wrong type', () => {
    expect(issuesOf(schema, withSession({ provider_id: 7 }))).toEqual([
      ['payment_collection.payment_sessions.0.provider_id', 'invalid_type'],
    ])
    expect(issuesOf(schema, withSession({ status: null }))).toEqual([
      ['payment_collection.payment_sessions.0.status', 'invalid_type'],
    ])
    expect(issuesOf(schema, withSession({ data: 'pi_1' }))).toEqual([
      ['payment_collection.payment_sessions.0.data', 'invalid_type'],
    ])
    expect(issuesOf(schema, withStripeData({ client_secret: 42 }))).toEqual([
      ['payment_collection.payment_sessions.0.data.client_secret', 'custom'],
    ])
    expect(issuesOf(schema, withStripeData({ id: '' }))).toEqual([
      ['payment_collection.payment_sessions.0.data.id', 'custom'],
    ])
  })
})

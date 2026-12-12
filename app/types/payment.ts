import { z } from '~/utils/zod'
import type {
  StorePaymentCollection,
  StorePaymentCollectionResponse,
  StorePaymentProvider,
  StorePaymentProviderListResponse,
  StorePaymentSession,
} from '@medusajs/types'
import { medusaStatus } from '~/types/medusa'
import type { MedusaResponseShape } from '~/types/medusa'
import { getStripePaymentMethod } from '~/utils/payment'

export interface PaymentProviderData {
  id: string
  label: string
  icon: string
}

/** Stripe methods the review step knows how to confirm. */
export type StripePaymentMethod = 'card' | 'blik' | 'p24'

/**
 * `paid` once Stripe has the payment, `redirected` while the customer pays
 * with Przelewy24, `unpaid` when Stripe finished without it (e.g. a BLIK
 * payment that wasn't approved).
 */
export type StripePaymentOutcome = 'paid' | 'unpaid' | 'redirected'

// Medusa's payment answers, checked in app/repository/payment.repository.ts
// with parseMedusaResponse() and the hard policy (#84): a payment never goes
// on with half an answer. Only what the payment and review steps read.

// The region's payment providers (`GET /store/payment-providers`): the payment
// step lists them by id and labels them from app/utils/payment.ts
export const medusaPaymentProviderListResponseSchema = z.looseObject({
  payment_providers: z.array(
    z.looseObject({
      id: z.string().min(1),
    } satisfies MedusaResponseShape<StorePaymentProvider>),
  ),
} satisfies MedusaResponseShape<StorePaymentProviderListResponse>)

// The Stripe fields of a session's `data` (Medusa keeps Stripe's
// PaymentIntent there): the review step confirms the payment with its
// `client_secret` and recognises it by its `id` (a payment already taken, the
// Przelewy24 return). Without them a Stripe session would look like one that
// needs no payment, so they are required for every Stripe method the review
// step confirms (getStripePaymentMethod()); other providers' data is free.
const STRIPE_SESSION_DATA_FIELDS = ['client_secret', 'id'] as const

const medusaPaymentSessionSchema = z
  .looseObject({
    provider_id: z.string().min(1),
    status: medusaStatus<StorePaymentSession['status']>(),
    data: z.record(z.string(), z.unknown()),
  } satisfies MedusaResponseShape<StorePaymentSession>)
  .superRefine((session, context) => {
    if (!getStripePaymentMethod(session.provider_id)) return

    STRIPE_SESSION_DATA_FIELDS.filter((field) => {
      const value = session.data[field]
      return typeof value !== 'string' || !value
    }).forEach((field) =>
      context.addIssue({
        code: 'custom',
        path: ['data', field],
        message: `Expected a non-empty string for a Stripe session's ${field}`,
      }),
    )
  })

// The payment collection after a session was started
// (`POST /store/payment-collections/:id/payment-sessions`). The storefront
// reads the session again from the refetched cart, the same session Medusa
// answers with here, so this is where a session without what the review step
// needs is caught, before the customer gets there.
export const medusaPaymentCollectionResponseSchema = z.looseObject({
  payment_collection: z.looseObject({
    payment_sessions: z.array(medusaPaymentSessionSchema).min(1),
  } satisfies MedusaResponseShape<StorePaymentCollection>),
} satisfies MedusaResponseShape<StorePaymentCollectionResponse>)

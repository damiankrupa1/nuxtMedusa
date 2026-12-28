import type {
  StoreCart,
  StorePaymentCollection,
  StorePaymentProviderFilters,
} from '@medusajs/types'
import { apiRepository } from '~/repository/api.repository'
import { MEDUSA_RESPONSE_POLICY } from '~/types/medusa'
import {
  medusaPaymentCollectionResponseSchema,
  medusaPaymentProviderListResponseSchema,
} from '~/types/payment'
import { parseMedusaResponse } from '~/utils/medusa-response'

// Both answers are checked with the hard policy (#84; schemas in
// app/types/payment.ts): one that doesn't match is reported once by
// request() and thrown, so the payment step shows its error instead of going
// on with a session it can't pay with.
export function paymentRepository() {
  const { client, request } = apiRepository()

  return {
    async listPaymentProviders(query: StorePaymentProviderFilters) {
      return await request(
        client.store.payment.listPaymentProviders({
          ...query,
        }),
        (answer) =>
          parseMedusaResponse(
            medusaPaymentProviderListResponseSchema,
            answer,
            'payment providers',
            MEDUSA_RESPONSE_POLICY.hard,
          ),
      )
    },

    async initiatePaymentSession(
      cart: StoreCart,
      provider_id: string,
    ): Promise<StorePaymentCollection> {
      const response = await request(
        client.store.payment.initiatePaymentSession(cart, {
          provider_id,
        }),
        (answer) =>
          parseMedusaResponse(
            medusaPaymentCollectionResponseSchema,
            answer,
            'payment collection',
            MEDUSA_RESPONSE_POLICY.hard,
          ),
      )
      return response.payment_collection
    },
  }
}

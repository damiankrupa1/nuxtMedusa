import type { APIRequestContext, APIResponse } from '@playwright/test'
import type { z } from 'zod'

import {
  MEDUSA_REGION_FIELDS,
  medusaRegionListResponseSchema,
} from '~/types/country'
import {
  medusaCustomerResponseSchema,
  medusaTokenRefreshSchema,
  medusaTokenSchema,
} from '~/types/customer'
import { medusaCompleteCartResponseSchema } from '~/types/order'
import {
  medusaPaymentCollectionResponseSchema,
  medusaPaymentProviderListResponseSchema,
} from '~/types/payment'
import { newGuestCustomer } from '~~/tests/e2e/support/checkout'
import {
  medusaBackendUrl,
  medusaPublishableKey,
} from '~~/tests/e2e/support/env'
import { expect, test } from '~~/tests/e2e/support/fixtures'
import { storeApi } from '~~/tests/e2e/support/medusa'
import { testData } from '~~/tests/e2e/support/test-data'

// The contract behind the narrow response schemas (#84): the real Medusa's
// answers, asked directly (not through the storefront, which would answer a
// mismatch with an error of its own), must match them. A backend upgrade that
// renames or retypes a field the storefront reads turns this red. The
// schemas are loose, so a field Medusa adds never does.

const headers = (token?: string) => ({
  'x-publishable-api-key': medusaPublishableKey,
  ...(token ? { authorization: `Bearer ${token}` } : {}),
})

// The issues only (paths and codes), so a failure names the field and never
// prints a token or the customer
const issuesOf = (schema: z.ZodType, body: unknown) =>
  schema.safeParse(body).error?.issues.map(({ path, code }) => ({
    path: path.join('.'),
    code,
  })) ?? []

async function json(response: APIResponse) {
  expect(response.status()).toBe(200)
  return response.json()
}

const post = (
  request: APIRequestContext,
  path: string,
  data: unknown,
  token?: string,
) =>
  request.post(`${medusaBackendUrl}${path}`, { data, headers: headers(token) })

test.describe(
  'Medusa answers the storefront relies on',
  { tag: '@medusa' },
  () => {
    test('the regions answer matches its schema', async ({ request }) => {
      const body = await json(
        await request.get(`${medusaBackendUrl}/store/regions`, {
          params: { fields: MEDUSA_REGION_FIELDS },
          headers: headers(),
        }),
      )

      expect(issuesOf(medusaRegionListResponseSchema, body)).toEqual([])
      expect(body.regions.length).toBeGreaterThan(0)
    })

    test('registration, the token refresh, login and the customer match their schemas', async ({
      request,
    }) => {
      const email = `e2e-contract-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`
      const password = 'e2e-password'

      // The calls server/repository/customer.repository.ts makes, in the order
      // the register and login routes make them
      const registered = await json(
        await post(request, '/auth/customer/emailpass/register', {
          email,
          password,
        }),
      )
      expect(issuesOf(medusaTokenSchema, registered.token)).toEqual([])

      const created = await json(
        await post(
          request,
          '/store/customers',
          { email, first_name: 'Contract', last_name: 'Check' },
          registered.token,
        ),
      )
      expect(issuesOf(medusaCustomerResponseSchema, created)).toEqual([])

      const refreshed = await json(
        await post(request, '/auth/token/refresh', {}, registered.token),
      )
      expect(issuesOf(medusaTokenRefreshSchema, refreshed)).toEqual([])

      const signedIn = await json(
        await post(request, '/auth/customer/emailpass', { email, password }),
      )
      expect(issuesOf(medusaTokenSchema, signedIn.token)).toEqual([])

      const me = await json(
        await request.get(`${medusaBackendUrl}/store/customers/me`, {
          headers: headers(signedIn.token),
        }),
      )
      expect(issuesOf(medusaCustomerResponseSchema, me)).toEqual([])

      const updated = await json(
        await post(
          request,
          '/store/customers/me',
          { first_name: 'Updated' },
          signedIn.token,
        ),
      )
      expect(issuesOf(medusaCustomerResponseSchema, updated)).toEqual([])
    })

    test('the payment answers and the cart completion match their schemas', async ({
      request,
    }) => {
      const customer = newGuestCustomer('contract')
      const region = await storeApi(request).findRegionByCountry(
        testData.countries.primary,
      )
      const get = async (path: string, params: Record<string, string>) =>
        await json(
          await request.get(`${medusaBackendUrl}${path}`, {
            params,
            headers: headers(),
          }),
        )

      // A cart that can be completed with the manual provider, set up the
      // way the checkout steps set it up
      const { products } = await get('/store/products', {
        handle: testData.products.shirt.handle,
        region_id: region.id,
        fields: 'id,*variants',
      })
      const variantId = products[0].variants[0].id
      const { cart } = await json(
        await post(request, '/store/carts', {
          region_id: region.id,
          email: customer.email,
        }),
      )
      await json(
        await post(request, `/store/carts/${cart.id}/line-items`, {
          variant_id: variantId,
          quantity: 1,
        }),
      )
      const address = {
        first_name: customer.firstName,
        last_name: customer.lastName,
        address_1: customer.address,
        postal_code: customer.postalCode,
        city: customer.city,
        phone: customer.phone,
        country_code: testData.countries.primary,
      }
      await json(
        await post(request, `/store/carts/${cart.id}`, {
          shipping_address: address,
          billing_address: address,
        }),
      )
      const { shipping_options: options } = await get(
        '/store/shipping-options',
        { cart_id: cart.id },
      )
      const option = options.find(
        ({ name }: { name: string }) =>
          name === testData.shippingOptions.standard.name,
      )
      expect(option, 'the seed has the standard delivery').toBeTruthy()
      await json(
        await post(request, `/store/carts/${cart.id}/shipping-methods`, {
          option_id: option.id,
        }),
      )

      // The calls app/repository/payment.repository.ts and cart.repository.ts
      // make (the SDK's initiatePaymentSession() is the two POSTs)
      const providers = await get('/store/payment-providers', {
        region_id: region.id,
      })
      expect(
        issuesOf(medusaPaymentProviderListResponseSchema, providers),
      ).toEqual([])

      const { payment_collection: created } = await json(
        await post(request, '/store/payment-collections', { cart_id: cart.id }),
      )
      const collection = await json(
        await post(
          request,
          `/store/payment-collections/${created.id}/payment-sessions`,
          { provider_id: testData.paymentProviders.manual.id },
        ),
      )
      expect(
        issuesOf(medusaPaymentCollectionResponseSchema, collection),
      ).toEqual([])

      const completed = await json(
        await post(request, `/store/carts/${cart.id}/complete`, {}),
      )
      expect(issuesOf(medusaCompleteCartResponseSchema, completed)).toEqual([])
      expect(completed.type).toBe('order')
    })
  },
)

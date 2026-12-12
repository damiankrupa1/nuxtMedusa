// Medusa answers recorded from the e2e Medusa (medusaDemo's e2e seed, Medusa
// 2.19.0) on 2026-11-21, for the narrow response schemas (#84). Only the
// e-mail is replaced; ids and timestamps are as Medusa sent them, and every
// field the storefront doesn't read is kept on purpose, so the tests show
// that the schemas let them through.

// GET /store/regions with the storefront's fields (MEDUSA_REGION_FIELDS)
export const medusaRegionListResponse = {
  regions: [
    {
      id: 'reg_01M7ZA4MYF3PJMA5KB6RF6Y0CF',
      countries: [
        {
          iso_2: 'pl',
          name: 'POLAND',
          display_name: 'Poland',
          region_id: 'reg_01M7ZA4MYF3PJMA5KB6RF6Y0CF',
        },
      ],
    },
    {
      id: 'reg_01M7ZA4MYZMD1MC5VV4NJTAH88',
      countries: [
        {
          iso_2: 'de',
          name: 'GERMANY',
          display_name: 'Germany',
          region_id: 'reg_01M7ZA4MYZMD1MC5VV4NJTAH88',
        },
      ],
    },
  ],
  count: 2,
  offset: 0,
  limit: 50,
}

// GET /store/customers/me (POST /store/customers and POST
// /store/customers/me answer the same shape). Not typed as
// StoreCustomerResponse: Medusa leaves out fields its type calls required
// (`default_billing_address_id`), and `metadata` is `null`.
export const medusaCustomerResponse = {
  customer: {
    id: 'cus_01M7ZA7KYX7XSJ3RQP7VF421XV',
    email: 'ada@example.com',
    company_name: null,
    first_name: 'Ada',
    last_name: 'Lovelace',
    phone: '+48 600 000 000',
    metadata: null,
    has_account: true,
    deleted_at: null,
    created_at: '2026-11-21T15:05:10.877Z',
    updated_at: '2026-11-21T15:05:10.877Z',
    addresses: [],
  },
}

// StoreOrderListResponse from `GET /store/orders` (Medusa 2.19): the list
// route's default fields plus the `items`, `payment_status` and
// `fulfillment_status` its workflow always adds. Totals are in the currency's
// major unit.
export const medusaOrderListResponse = {
  orders: [
    {
      id: 'order_01KDEMO0000000000000000001',
      status: 'pending',
      summary: { current_order_total: 199, original_order_total: 199 },
      display_id: 12,
      custom_display_id: null,
      total: 199,
      currency_code: 'pln',
      metadata: null,
      created_at: '2026-11-20T23:30:00.000Z',
      updated_at: '2026-11-20T23:30:00.000Z',
      payment_status: 'captured',
      fulfillment_status: 'shipped',
      items: [
        {
          id: 'ordli_01KDEMO0000000000000000001',
          title: 'Linen shirt',
          quantity: 2,
          thumbnail: null,
          unit_price: 99.5,
        },
        {
          id: 'ordli_01KDEMO0000000000000000002',
          title: 'Wool scarf',
          quantity: 1,
          thumbnail: 'https://cdn.example.com/scarf.jpg',
          unit_price: 0,
        },
      ],
    },
  ],
  count: 1,
  offset: 0,
  limit: 10,
}

// The payment and cart completion answers below were NOT recorded: they are
// written from @medusajs/types 2.19 and the fields Medusa 2.19's store routes
// return by default, with made-up ids and a fake Stripe secret.
// tests/e2e/specs/contract/medusa-responses.spec.ts checks the real answers
// (manual provider and an order) against the same schemas.

// GET /store/payment-providers?region_id=...
export const medusaPaymentProviderListResponse = {
  payment_providers: [
    { id: 'pp_system_default', is_enabled: true },
    { id: 'pp_stripe_stripe', is_enabled: true },
  ],
  count: 2,
  offset: 0,
  limit: 20,
}

const paymentSession = {
  id: 'payses_01KDEMO0000000000000000001',
  amount: 264.99,
  currency_code: 'pln',
  provider_id: 'pp_system_default',
  data: {},
  context: {},
  status: 'pending',
  authorized_at: null,
  payment_collection_id: 'pay_col_01KDEMO0000000000000000001',
  metadata: null,
  created_at: '2026-11-21T15:10:00.000Z',
  updated_at: '2026-11-21T15:10:00.000Z',
  deleted_at: null,
}

const paymentCollection = {
  id: 'pay_col_01KDEMO0000000000000000001',
  currency_code: 'pln',
  amount: 264.99,
  status: 'not_paid',
}

// POST /store/payment-collections/:id/payment-sessions, manual provider
export const medusaPaymentCollectionResponse = {
  payment_collection: {
    ...paymentCollection,
    payment_sessions: [paymentSession],
  },
}

// The same with the Stripe card provider: Medusa keeps Stripe's
// PaymentIntent as the session's data
export const medusaStripePaymentCollectionResponse = {
  payment_collection: {
    ...paymentCollection,
    payment_sessions: [
      {
        ...paymentSession,
        provider_id: 'pp_stripe_stripe',
        data: {
          id: 'pi_0000000000000000000demo',
          object: 'payment_intent',
          amount: 26499,
          currency: 'pln',
          status: 'requires_payment_method',
          client_secret: 'pi_0000000000000000000demo_secret_notarealsecret',
        },
      },
    ],
  },
}

// POST /store/carts/:id/complete, an order placed
export const medusaCompletedCartResponse = {
  type: 'order',
  order: {
    id: 'order_01KDEMO0000000000000000002',
    display_id: 13,
    status: 'pending',
    email: 'ada@example.com',
    currency_code: 'pln',
    total: 264.99,
    created_at: '2026-11-21T15:11:00.000Z',
    updated_at: '2026-11-21T15:11:00.000Z',
  },
}

// The same route when Medusa couldn't authorize the payment
export const medusaFailedCartCompletionResponse = {
  type: 'cart',
  cart: { id: 'cart_01KDEMO0000000000000000001', completed_at: null },
  error: {
    message: 'Payment authorization failed',
    name: 'Error',
    type: 'payment_authorization_error',
  },
}

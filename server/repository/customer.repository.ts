import type Medusa from '@medusajs/js-sdk'
import type {
  StoreCustomerResponse,
  StoreOrder,
  StoreOrderListResponse,
} from '@medusajs/types'
import type {
  LoginCustomerData,
  RegisterCustomerData,
  UpdateCustomerData,
} from '~/types/customer'
import {
  medusaCustomerResponseSchema,
  medusaTokenRefreshSchema,
  medusaTokenSchema,
} from '~/types/customer'
import { MEDUSA_RESPONSE_POLICY } from '~/types/medusa'
import type { CustomerOrdersQuery } from '~/types/order'
import { medusaCustomerOrderListResponseSchema } from '~/types/order'
import { parseMedusaResponse } from '~/utils/medusa-response'

const bearer = (token: string) => ({
  Authorization: `Bearer ${token}`,
})

// The actor and provider of the store's customers, for the SDK's
// auth.login()/auth.register() (`POST /auth/customer/emailpass[/register]`)
const ACTOR = 'customer'
const PROVIDER = 'emailpass'

// Medusa's order list adds the items and both statuses itself, which is all
// the list shows. The details also need what Medusa's single-order route
// returns by default (`GET /store/orders/:id`) and what the confirmation page
// asks for on top: the totals, the addresses, the shipping method and the
// payments. `+` adds to Medusa's defaults instead of replacing them.
const ORDER_DETAILS_FIELDS = [
  '+email',
  '+subtotal',
  '+tax_total',
  '+discount_total',
  '+shipping_subtotal',
  '*items.variant',
  '*items.variant.product',
  '*shipping_address',
  '*billing_address',
  '*shipping_methods',
  '*payment_collections.payments',
].join(',')

// The only place on the server that knows Medusa's customer and auth calls
// (`emailpass` for the `customer` actor, the bearer header). The handlers in
// server/api/customers/** keep the HTTP side: the parsed body, the
// `medusa_jwt` cookie and the statuses.
//
// It takes the request's own client (`serverMedusaClient(event)`), never one
// shared at module level, and every call that acts as a customer gets that
// customer's token as an argument and sends it as `Authorization: Bearer
// <token>` itself, so nothing depends on a token kept on the client.
//
// Login and register use the SDK's auth.login()/auth.register(). That is
// safe only with the server client's `auth: { type: 'jwt',
// jwtTokenStorageMethod: 'nostore' }` (server/utils/medusa.ts): with the
// page client's `type: 'session'`, auth.login() follows the token with
// `POST /auth/session`, a Medusa cookie session this server never uses and
// nothing ends (#82), and with 'local' storage auth.register() rejects
// unhandled on the server. tests/unit/server/customer.repository.test.ts runs
// both against the installed SDK with that config and a stubbed network.
//
// Medusa errors are not caught or reported here: they reach
// defineWrappedResponseHandler(), which reports them once (source
// `server-api`) and keeps their status and message, as it did before this
// repository existed.
//
// Every answer is checked with parseMedusaResponse() and the hard policy
// (#84; schemas in app/types/customer.ts): a session never goes on with half
// an answer. One that doesn't match throws `Unexpected <label> response from
// Medusa`, which the wrapper reports once and answers with a 500; login and
// register then set no session cookie (or clear it, after the first call).
export function customerRepository(medusa: Medusa) {
  const customerAnswer = (answer: StoreCustomerResponse) =>
    parseMedusaResponse(
      medusaCustomerResponseSchema,
      answer,
      'customer',
      MEDUSA_RESPONSE_POLICY.hard,
    )

  return {
    // Returns the session token. Medusa also answers a login with a redirect
    // (`location`, third-party auth), an MFA challenge or a verification
    // step, which the SDK returns as an object; none of them is a session for
    // this store, so they are an unexpected answer (a 500 through the handler
    // wrapper). An answer without a token is one too: the SDK throws on it.
    async login({ email, password }: LoginCustomerData): Promise<string> {
      const answer = await medusa.auth.login(ACTOR, PROVIDER, {
        email,
        password,
      })

      return parseMedusaResponse(
        medusaTokenSchema,
        answer,
        'login',
        MEDUSA_RESPONSE_POLICY.hard,
      )
    },

    // Creates the auth identity only and returns its token (the SDK throws
    // when there is none); the customer itself is created with
    // createCustomer() and that token.
    async register({
      email,
      password,
    }: Pick<RegisterCustomerData, 'email' | 'password'>): Promise<string> {
      const answer = await medusa.auth.register(ACTOR, PROVIDER, {
        email,
        password,
      })

      return parseMedusaResponse(
        medusaTokenSchema,
        answer,
        'registration',
        MEDUSA_RESPONSE_POLICY.hard,
      )
    },

    // The registration token belongs to the auth identity alone (an empty
    // `actor_id`), so Medusa refuses it for `/store/customers/me`. Once the
    // customer exists, Medusa's refresh route (`POST /auth/token/refresh`)
    // issues a token for that customer, which is the session. Like login and
    // register, this is safe because the server client stores nothing
    // (`nostore`). An MFA or verification answer also carries a token, but
    // one without an actor, so it is an unexpected one here, like it is for
    // login.
    async refreshToken(token: string): Promise<string> {
      const answer = await medusa.auth.refresh(bearer(token))

      return parseMedusaResponse(
        medusaTokenRefreshSchema,
        answer,
        'token refresh',
        MEDUSA_RESPONSE_POLICY.hard,
      ).token
    },

    async createCustomer(
      token: string,
      {
        email,
        first_name,
        last_name,
        phone,
      }: Omit<RegisterCustomerData, 'password'>,
    ): Promise<StoreCustomerResponse> {
      return customerAnswer(
        await medusa.store.customer.create(
          { email, first_name, last_name, phone },
          {},
          bearer(token),
        ),
      )
    },

    // Rejects like any other call when Medusa refuses the token (a 401);
    // GET /api/customers/me turns that into `{ customer: null }`, login keeps
    // it as an error. Without a session there is no token and no call: GET me
    // answers `{ customer: null }` itself.
    async retrieveCustomer(token: string): Promise<StoreCustomerResponse> {
      return customerAnswer(
        await medusa.store.customer.retrieve({}, bearer(token)),
      )
    },

    async updateCustomer(
      token: string,
      data: UpdateCustomerData,
    ): Promise<StoreCustomerResponse> {
      return customerAnswer(
        await medusa.store.customer.update(data, {}, bearer(token)),
      )
    },

    // The customer's own orders, newest first. Medusa filters by the token's
    // customer, so a page of someone else's orders can't be asked for.
    async listOrders(
      token: string,
      { limit, offset }: CustomerOrdersQuery,
    ): Promise<StoreOrderListResponse> {
      return parseMedusaResponse(
        medusaCustomerOrderListResponseSchema,
        await medusa.store.order.list(
          { limit, offset, order: '-created_at' },
          bearer(token),
        ),
        'order list',
        MEDUSA_RESPONSE_POLICY.hard,
      )
    },

    // One of the customer's orders, or `null` when the customer has no order
    // with that id (it doesn't exist, or it is someone else's, which Medusa
    // doesn't tell apart). Asked through the list with an `id` filter instead
    // of `GET /store/orders/:id`: that route answers any order to whoever
    // knows its id (the confirmation page after a guest checkout relies on
    // it), while the list is always scoped to the token's customer.
    async retrieveOrder(
      token: string,
      orderId: string,
    ): Promise<StoreOrder | null> {
      const answer = parseMedusaResponse(
        medusaCustomerOrderListResponseSchema,
        await medusa.store.order.list(
          { id: orderId, limit: 1, fields: ORDER_DETAILS_FIELDS },
          bearer(token),
        ),
        'order',
        MEDUSA_RESPONSE_POLICY.hard,
      )

      return answer.orders.find((order) => order.id === orderId) ?? null
    },
  }
}

import { z } from '~/utils/zod'
import type {
  StoreCompleteCartResponse,
  StoreOrder,
  StoreOrderListResponse,
  StoreOrderLineItem,
} from '@medusajs/types'
import { medusaStatus } from '~/types/medusa'
import type { MedusaResponseShape } from '~/types/medusa'

// The signed-in customer's orders (server/api/customers/orders/**). Medusa
// only lists orders to the customer whose token it gets, so the account never
// sees another customer's order (a guest checkout's order has no customer and
// is not listed).

export const CUSTOMER_ORDERS_DEFAULT_LIMIT = 10
export const CUSTOMER_ORDERS_MAX_LIMIT = 50

// The cache keys of the order list are `orders:me:<limit>:<offset>` and of an
// order page `orders:me:order:<id>`; a new order, a sign-in and a sign-out
// clear them all (usePlaceOrder, customer.service.ts)
export const CUSTOMER_ORDERS_CACHE_PREFIX = 'orders:me:'

// Query of `GET /api/customers/orders`. A whitelist: anything else (a
// `fields`, an `id` filter, an `order`) is dropped, so the browser can't
// widen what Medusa is asked for. The sort order is the server's: newest first.
export const customerOrdersQuerySchema = z.object({
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(CUSTOMER_ORDERS_MAX_LIMIT)
    .default(CUSTOMER_ORDERS_DEFAULT_LIMIT),
  offset: z.coerce.number().int().min(0).default(0),
})

export type CustomerOrdersQuery = z.infer<typeof customerOrdersQuerySchema>

// `GET /api/customers/orders/<orderId>`: an order id is Medusa's `order_...`
// ULID; anything else is refused before Medusa is asked.
export const customerOrderParamsSchema = z.object({
  orderId: z.string().regex(/^order_[A-Za-z0-9]+$/, 'Expected an order id'),
})

// Medusa's order, narrowed to what the account reads (#84; hard policy: the
// list and the details are shown to a customer who is signed in, and a
// changed answer is ours to fix, so it is reported by the handler wrapper
// and not papered over). The status fields are plain strings: Medusa's
// unions of them grow between versions, and the account labels one it doesn't
// know with its raw value instead of failing the whole list (medusaStatus()).

const medusaOrderItemSchema = z.looseObject({
  id: z.string().min(1),
  title: z.string(),
  quantity: z.number(),
  thumbnail: z.string().nullable(),
} satisfies MedusaResponseShape<StoreOrderLineItem>)

export const medusaCustomerOrderSchema = z.looseObject({
  id: z.string().min(1),
  display_id: z.number(),
  created_at: z.string(),
  currency_code: z.string().min(1),
  total: z.number(),
  status: medusaStatus<StoreOrder['status']>(),
  payment_status: medusaStatus<StoreOrder['payment_status']>(),
  fulfillment_status: medusaStatus<StoreOrder['fulfillment_status']>(),
  items: z.array(medusaOrderItemSchema).nullable(),
} satisfies MedusaResponseShape<StoreOrder>)

export const medusaCustomerOrderListResponseSchema = z.looseObject({
  orders: z.array(medusaCustomerOrderSchema),
  count: z.number(),
  offset: z.number(),
  limit: z.number(),
} satisfies MedusaResponseShape<StoreOrderListResponse>)

export type CustomerOrder = z.infer<typeof medusaCustomerOrderSchema>

// What `GET /api/customers/orders` answers: Medusa's page, as checked above
export interface CustomerOrderListResponse {
  orders: CustomerOrder[]
  count: number
  offset: number
  limit: number
}

type MedusaCompletedCart = Extract<StoreCompleteCartResponse, { type: 'order' }>
type MedusaFailedCartCompletion = Extract<
  StoreCompleteCartResponse,
  { type: 'cart' }
>

// Medusa's answer to completing the cart (`POST /store/carts/:id/complete`,
// cartRepository().completeOrder()), checked with the hard policy (#84): the
// storefront never guesses whether an order was placed. `type: 'order'` is a
// placed order, whose id the confirmation page is routed on; `type: 'cart'`
// is a payment Medusa couldn't authorize, whose error message the review step
// shows and whose type goes to Sentry. Neither the order's other fields nor
// the returned cart are read (the cart is fetched again).
export const medusaCompleteCartResponseSchema = z.discriminatedUnion('type', [
  z.looseObject({
    type: z.literal('order'),
    order: z.looseObject({
      id: z.string().min(1),
    } satisfies MedusaResponseShape<StoreOrder>),
  } satisfies MedusaResponseShape<MedusaCompletedCart>),
  z.looseObject({
    type: z.literal('cart'),
    error: z.looseObject({
      message: z.string(),
      type: z.string(),
    } satisfies MedusaResponseShape<MedusaFailedCartCompletion['error']>),
  } satisfies MedusaResponseShape<MedusaFailedCartCompletion>),
])

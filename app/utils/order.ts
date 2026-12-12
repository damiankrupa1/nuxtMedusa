import type { CustomerOrder } from '~/types/order'

// What the storefront says about an order, from Medusa's statuses. Medusa
// keeps three (`status`, `payment_status`, `fulfillment_status`); a customer
// wants one answer, so the most advanced fulfillment state wins, a canceled
// order is canceled whatever else it is, and anything unknown (a status a
// newer Medusa adds) reads as "processing" instead of failing.
export type OrderStatusKey =
  | 'canceled'
  | 'requiresAction'
  | 'delivered'
  | 'partiallyDelivered'
  | 'shipped'
  | 'partiallyShipped'
  | 'fulfilled'
  | 'partiallyFulfilled'
  | 'processing'

const FULFILLMENT_STATUS_KEYS: Record<string, OrderStatusKey> = {
  delivered: 'delivered',
  partially_delivered: 'partiallyDelivered',
  shipped: 'shipped',
  partially_shipped: 'partiallyShipped',
  fulfilled: 'fulfilled',
  partially_fulfilled: 'partiallyFulfilled',
}

export function getOrderStatusKey(
  order: Pick<CustomerOrder, 'status' | 'fulfillment_status'>,
): OrderStatusKey {
  if (order.status === 'canceled' || order.fulfillment_status === 'canceled') {
    return 'canceled'
  }
  if (order.status === 'requires_action') return 'requiresAction'

  return FULFILLMENT_STATUS_KEYS[order.fulfillment_status] ?? 'processing'
}

export function getOrderItemCount(order: Pick<CustomerOrder, 'items'>): number {
  return (order.items ?? []).reduce((sum, item) => sum + item.quantity, 0)
}

// The shop's own time zone, not the visitor's: the server render and the
// browser must print the same date (a hydration mismatch otherwise), and an
// order placed just after midnight in Poland must not show the previous day
// to a server running in UTC.
export const SHOP_TIME_ZONE = 'Europe/Warsaw'

export function formatOrderDate(date: string | Date, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'long',
    timeZone: SHOP_TIME_ZONE,
  }).format(new Date(date))
}

import type { StoreOrder } from '@medusajs/types'
import { apiRepository } from '~/repository/api.repository'
import { getErrorStatus } from '~/utils/http-error'
import type {
  CustomerResponse,
  LoginCustomerData,
  RegisterCustomerData,
  UpdateCustomerData,
} from '~/types/customer'
import type {
  CustomerOrderListResponse,
  CustomerOrdersQuery,
} from '~/types/order'

export function customerRepository() {
  const { request } = apiRepository()
  // The session is the HttpOnly `medusa_jwt` cookie, so `me` must be asked
  // with the visitor's cookies. In a server render the global $fetch sends
  // none (the customer always looked signed out); useRequestFetch() forwards
  // the page request's headers. In the browser it is $fetch itself. Taken
  // here, while the Nuxt context of the calling setup is active.
  const requestFetch = useRequestFetch()

  return {
    async fetchCustomer(): Promise<CustomerResponse> {
      return await request(requestFetch<CustomerResponse>('/api/customers/me'))
    },

    async registerCustomer(
      data: RegisterCustomerData,
    ): Promise<CustomerResponse> {
      return await request(
        $fetch<CustomerResponse>('/api/customers/register', {
          method: 'POST',
          body: data,
        }),
      )
    },

    async loginCustomer(data: LoginCustomerData): Promise<CustomerResponse> {
      return await request(
        $fetch<CustomerResponse>('/api/customers/login', {
          method: 'POST',
          body: data,
        }),
      )
    },

    async logoutCustomer(): Promise<void> {
      await request(
        $fetch('/api/customers/logout', {
          method: 'DELETE',
        }),
      )
    },

    async updateCustomer(data: UpdateCustomerData): Promise<CustomerResponse> {
      return await request(
        $fetch<CustomerResponse>('/api/customers/me', {
          method: 'POST',
          body: data,
        }),
      )
    },

    // Like `me`, asked with the visitor's cookies (the session is HttpOnly),
    // so a server render of the account page has the list too.
    async fetchOrders(
      query: CustomerOrdersQuery,
    ): Promise<CustomerOrderListResponse> {
      return await request(
        requestFetch<CustomerOrderListResponse>('/api/customers/orders', {
          query,
        }),
      )
    },

    // `null` when the customer has no such order, as the by-handle catalog
    // lookups do, so the page can answer a 404 (see useNotFoundWhenMissing).
    async fetchOrder(orderId: string): Promise<StoreOrder | null> {
      try {
        const { order } = await requestFetch<{ order: StoreOrder }>(
          `/api/customers/orders/${encodeURIComponent(orderId)}`,
        )
        return order
      } catch (error) {
        if (getErrorStatus(error) === 404) return null
        return await request(Promise.reject(error))
      }
    },
  }
}

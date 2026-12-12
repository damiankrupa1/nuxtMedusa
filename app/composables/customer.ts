import { customerRepository } from '~/repository/customer.repository'
import { useCustomerService } from '~/services/customer.service'
import type { StoreOrder } from '@medusajs/types'
import type {
  CustomerResponse,
  LoginCustomerData,
  RegisterCustomerData,
  UpdateCustomerData,
} from '~/types/customer'
import {
  CUSTOMER_ORDERS_CACHE_PREFIX,
  CUSTOMER_ORDERS_DEFAULT_LIMIT,
} from '~/types/order'

const extractErrorMessage = (err: unknown, fallback: string) => {
  const errorResponse = err as {
    data?: { message?: string }
    message?: string
  }

  return errorResponse.data?.message || errorResponse.message || fallback
}

// The customer depends on the visitor's session cookie. Per-visitor pages
// (account, wishlist) get it in the server render already, so a signed-in
// customer never sees the sign-in form or the guest banner flash. A page
// shared through the CDN cache (`cdnCache`) must render the same for every
// visitor, so there it is fetched in the browser only.
export const useFetchCustomer = () => {
  const { fetchCustomer } = customerRepository()
  const route = useRoute()

  return useLazyAsyncData('customer', async () => await fetchCustomer(), {
    server: !route.meta.cdnCache,
  })
}

export const useCustomer = () => {
  const { data: customerData } = useFetchCustomer()

  return {
    customer: computed(() => customerData.value?.customer || null),
    isAuthenticated: computed(() => !!customerData.value?.customer),
  }
}

// The signed-in customer's orders, one page at a time (newest first). Per
// visitor, so it is fetched in the server render of the account page too (the
// repository forwards the cookie) and never on a `cdnCache` page. A signed-out
// visitor never reaches it: the account page shows the sign-in form instead.
// The key encodes the page; CUSTOMER_ORDERS_CACHE_PREFIX is what a new order,
// a sign-in and a sign-out clear (the order pages share it).
export const useFetchCustomerOrders = (page: MaybeRefOrGetter<number>) => {
  const { fetchOrders } = customerRepository()
  const limit = CUSTOMER_ORDERS_DEFAULT_LIMIT
  const offset = computed(() => (Math.max(toValue(page), 1) - 1) * limit)

  return useLazyAsyncData(
    () => `${CUSTOMER_ORDERS_CACHE_PREFIX}${limit}:${offset.value}`,
    async () => await fetchOrders({ limit, offset: offset.value }),
  )
}

export const useFetchCustomerOrder = (orderId: string) => {
  const { fetchOrder } = customerRepository()

  return useLazyAsyncData<StoreOrder | null>(
    `${CUSTOMER_ORDERS_CACHE_PREFIX}order:${orderId}`,
    async () => await fetchOrder(orderId),
  )
}

export const useRegisterCustomer = () => {
  const { register } = useCustomerService()

  const loading = ref(false)
  const error = ref<string | null>(null)
  const data = ref<CustomerResponse | null>(null)

  const mutate = async (registerData: RegisterCustomerData) => {
    loading.value = true
    error.value = null

    try {
      data.value = await register(registerData)
      return data.value
    } catch (err: unknown) {
      error.value = extractErrorMessage(
        err,
        'An error occurred during registration',
      )
      throw err
    } finally {
      loading.value = false
    }
  }

  return {
    data,
    loading,
    error,
    mutate,
  }
}

export const useLoginCustomer = () => {
  const { login } = useCustomerService()

  const loading = ref(false)
  const error = ref<string | null>(null)
  const data = ref<CustomerResponse | null>(null)

  const mutate = async (loginData: LoginCustomerData) => {
    loading.value = true
    error.value = null

    try {
      data.value = await login(loginData)
      return data.value
    } catch (err: unknown) {
      error.value = extractErrorMessage(err, 'Invalid email or password')
      throw err
    } finally {
      loading.value = false
    }
  }

  return {
    data,
    loading,
    error,
    mutate,
  }
}

export const useLogoutCustomer = () => {
  const { logout } = useCustomerService()

  const loading = ref(false)

  const mutate = async () => {
    loading.value = true

    try {
      await logout()
    } catch {
      // Silence error
    } finally {
      loading.value = false
    }
  }

  return {
    loading,
    mutate,
  }
}

export const useUpdateCustomer = () => {
  const { updateCustomer } = useCustomerService()

  const loading = ref(false)
  const error = ref<string | null>(null)
  const data = ref<CustomerResponse | null>(null)

  const mutate = async (updateData: UpdateCustomerData) => {
    loading.value = true
    error.value = null

    try {
      data.value = await updateCustomer(updateData)
      return data.value
    } catch (err: unknown) {
      const errorResponse = err as { status?: number }

      if (errorResponse.status === 401) {
        await refreshNuxtData('customer')
      }

      error.value = extractErrorMessage(
        err,
        'An error occurred while updating your profile',
      )
      throw err
    } finally {
      loading.value = false
    }
  }

  return {
    data,
    loading,
    error,
    mutate,
  }
}

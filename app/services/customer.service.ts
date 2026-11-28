import { customerRepository } from '~/repository/customer.repository'
import { CUSTOMER_ORDERS_CACHE_PREFIX } from '~/types/order'
import type {
  LoginCustomerData,
  RegisterCustomerData,
  UpdateCustomerData,
} from '~/types/customer'

// The order list and the order pages are the signed-in customer's own, kept
// under one key prefix. They must not outlive the session they were fetched
// in: the next customer on this browser would otherwise be shown them from
// the page's cache.
const clearCustomerOrders = () =>
  clearNuxtData((key) => key.startsWith(CUSTOMER_ORDERS_CACHE_PREFIX))

export const useCustomerService = () => {
  const {
    fetchCustomer,
    registerCustomer,
    loginCustomer,
    logoutCustomer,
    updateCustomer: repositoryUpdateCustomer,
  } = customerRepository()

  const getCustomer = async () => await fetchCustomer()

  const register = async (data: RegisterCustomerData) => {
    const response = await registerCustomer(data)
    clearCustomerOrders()
    await refreshNuxtData('customer')
    return response
  }

  const login = async (data: LoginCustomerData) => {
    const response = await loginCustomer(data)
    clearCustomerOrders()
    await refreshNuxtData('customer')
    return response
  }

  const logout = async () => {
    await logoutCustomer()
    clearCustomerOrders()
    await refreshNuxtData('customer')
  }

  const updateCustomer = async (data: UpdateCustomerData) => {
    const response = await repositoryUpdateCustomer(data)
    await refreshNuxtData('customer')
    return response
  }

  return {
    getCustomer,
    register,
    login,
    logout,
    updateCustomer,
  }
}

import { defineComponent, h } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { clearNuxtData, useState } from 'nuxt/app'

import AccountOrdersPage from '~/pages/[countryCode]/account/orders/index.vue'
import { customerRepository } from '~/repository/customer.repository'
import type { BaseRegionCountryWithRegionId } from '~/types/country'
import type { CustomerOrderListResponse } from '~/types/order'
import { medusaOrderListResponse } from '~~/tests/fixtures/medusa'

vi.mock('~/repository/customer.repository', () => ({
  customerRepository: vi.fn(),
}))

// The account's order list (#123): the states the customer sees. The
// repository is the boundary that is faked; no request leaves the test.

const fetchOrders = vi.fn()

const mountPage = async () => {
  const wrapper = await mountSuspended(
    defineComponent({
      setup() {
        useState<BaseRegionCountryWithRegionId | null>('country').value = {
          iso_2: 'pl',
          region_id: 'reg_pl',
        } as BaseRegionCountryWithRegionId

        return () => h(AccountOrdersPage)
      },
    }),
    { global: { stubs: { NuxtImg: true } } },
  )
  await flushPromises()
  return wrapper
}

const page = (
  orders: CustomerOrderListResponse['orders'],
  count = orders.length,
) => ({ orders, count, offset: 0, limit: 10 })

describe('account orders page in Nuxt', () => {
  beforeEach(() => {
    clearNuxtData()
    fetchOrders.mockReset()
    vi.mocked(customerRepository).mockReturnValue({
      fetchOrders,
    } as unknown as ReturnType<typeof customerRepository>)
  })

  it('lists each order with its number, items, status, total and a link to it', async () => {
    fetchOrders.mockResolvedValue(
      page(
        medusaOrderListResponse.orders as CustomerOrderListResponse['orders'],
      ),
    )

    const wrapper = await mountPage()
    const rows = wrapper.findAll('section ul li')

    expect(wrapper.get('h2').text()).toContain('(1)')
    expect(rows).toHaveLength(1)
    const text = rows[0]!.text()
    expect(text).toContain('Order #12')
    expect(text).toContain('Items: 3')
    expect(text).toContain('Shipped')
    expect(rows[0]!.get('a').attributes('href')).toBe(
      '/pl/account/orders/order_01KDEMO0000000000000000001',
    )
  })

  it('asks for the first page, ten at a time', async () => {
    fetchOrders.mockResolvedValue(page([]))

    await mountPage()

    expect(fetchOrders).toHaveBeenCalledWith({ limit: 10, offset: 0 })
  })

  it('shows the empty state with a way to the store when there are no orders', async () => {
    fetchOrders.mockResolvedValue(page([]))

    const wrapper = await mountPage()

    expect(wrapper.text()).toContain('You have no orders yet')
    expect(wrapper.get('a[href="/pl/store"]').text()).toContain(
      'Go to the store',
    )
    expect(wrapper.find('section ul li').exists()).toBe(false)
  })

  it('shows the error and retries, not the empty state, when the request fails', async () => {
    fetchOrders.mockRejectedValueOnce(new Error('network down'))

    const wrapper = await mountPage()

    expect(wrapper.text()).toContain('Could not load your orders.')
    expect(wrapper.text()).not.toContain('You have no orders yet')

    fetchOrders.mockResolvedValue(
      page(
        medusaOrderListResponse.orders as CustomerOrderListResponse['orders'],
      ),
    )
    await wrapper.get('button').trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('Order #12')
    expect(wrapper.text()).not.toContain('Could not load your orders.')
  })

  it('shows skeletons, not the empty state, while the orders load', async () => {
    fetchOrders.mockReturnValue(new Promise(() => {}))

    const wrapper = await mountPage()

    expect(wrapper.find('[aria-busy="true"]').exists()).toBe(true)
    expect(wrapper.text()).not.toContain('You have no orders yet')
  })

  it('paginates only when there is more than a page', async () => {
    const orders =
      medusaOrderListResponse.orders as CustomerOrderListResponse['orders']
    const pageButtons = (wrapper: Awaited<ReturnType<typeof mountPage>>) =>
      wrapper.findAll('button').filter((button) => button.text() === '2')

    fetchOrders.mockResolvedValue(page(orders, 11))
    expect(pageButtons(await mountPage())).toHaveLength(1)

    clearNuxtData()
    fetchOrders.mockResolvedValue(page(orders, 10))
    expect(pageButtons(await mountPage())).toHaveLength(0)
  })
})

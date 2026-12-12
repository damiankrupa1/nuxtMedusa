import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { clearNuxtData } from 'nuxt/app'

import AccountDetailsPage from '~/pages/[countryCode]/account/index.vue'
import { customerRepository } from '~/repository/customer.repository'
import { medusaCustomerResponse } from '~~/tests/fixtures/medusa'

vi.mock('~/repository/customer.repository', () => ({
  customerRepository: vi.fn(),
}))

// "My details" (#124): the form is filled with the customer, saves the name
// and phone through the repository and never offers the e-mail for editing.

const fetchCustomer = vi.fn()
const updateCustomer = vi.fn()

const mountPage = async () => {
  const wrapper = await mountSuspended(AccountDetailsPage)
  await flushPromises()
  return wrapper
}

const input = (wrapper: Awaited<ReturnType<typeof mountPage>>, name: string) =>
  wrapper.get<HTMLInputElement>(`input[name="${name}"]`)

describe('account details page in Nuxt', () => {
  beforeEach(() => {
    clearNuxtData()
    fetchCustomer.mockReset().mockResolvedValue(medusaCustomerResponse)
    updateCustomer.mockReset()
    vi.mocked(customerRepository).mockReturnValue({
      fetchCustomer,
      updateCustomer,
    } as unknown as ReturnType<typeof customerRepository>)
  })

  it("fills the form with the customer's name and phone", async () => {
    const wrapper = await mountPage()

    expect(input(wrapper, 'first_name').element.value).toBe('Ada')
    expect(input(wrapper, 'last_name').element.value).toBe('Lovelace')
    expect(input(wrapper, 'phone').element.value).toBe('+48 600 000 000')
  })

  it('shows the e-mail, but not as something to edit', async () => {
    const wrapper = await mountPage()
    const email = input(wrapper, 'email')

    expect(email.element.value).toBe('ada@example.com')
    expect(email.element.disabled).toBe(true)
    expect(email.element.readOnly).toBe(true)
  })

  it('saves the trimmed name and phone, without the e-mail, and says so', async () => {
    updateCustomer.mockResolvedValue(medusaCustomerResponse)
    const wrapper = await mountPage()

    await input(wrapper, 'first_name').setValue('  Augusta Ada ')
    await input(wrapper, 'phone').setValue('')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(updateCustomer).toHaveBeenCalledOnce()
    expect(updateCustomer).toHaveBeenCalledWith({
      first_name: 'Augusta Ada',
      last_name: 'Lovelace',
      phone: '',
    })
    expect(wrapper.text()).toContain('Your details were saved.')
  })

  it('takes the "saved" message away when the form is edited again', async () => {
    updateCustomer.mockResolvedValue(medusaCustomerResponse)
    const wrapper = await mountPage()
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(wrapper.text()).toContain('Your details were saved.')

    await input(wrapper, 'last_name').setValue('King')

    expect(wrapper.text()).not.toContain('Your details were saved.')
  })

  it('does not save a name that is too short', async () => {
    const wrapper = await mountPage()

    await input(wrapper, 'first_name').setValue('A')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(updateCustomer).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain(
      'First name must contain at least 2 characters',
    )
  })

  it("shows the server's message and no success when saving fails", async () => {
    updateCustomer.mockRejectedValue({ data: { message: 'Medusa said no' } })
    const wrapper = await mountPage()

    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(wrapper.text()).toContain('Medusa said no')
    expect(wrapper.text()).not.toContain('Your details were saved.')
  })
})

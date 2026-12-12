import { beforeEach, describe, expect, it, vi } from 'vitest'
import { clearNuxtData } from 'nuxt/app'
import type { StoreProduct } from '@medusajs/types'

import DeliveryInfo from '~/components/product/delivery-info.vue'
import PurchasePanel from '~/components/product/purchase-panel.vue'
import { cmsRepository } from '~/repository/cms.repository'
import type { CmsFooterContent, CmsProductPageInfo } from '~/types/cms'
import { mountWithCountry } from '~~/tests/nuxt/components/mount-with-country'

vi.mock('~/repository/cms.repository', () => ({
  cmsRepository: vi.fn(),
}))

// The product page's reassurance copy is the Payload ProductPageInfo global
// (#127): there is no static copy behind it, so without the global (or with an
// optional field left empty) the line is simply not there.
const pageInfo: CmsProductPageInfo = {
  freeShipping: 'Darmowa dostawa od 500 zł',
  carriers: 'Tylko kurier.',
  returns: '14 dni na zwrot',
  priceNote: 'Cena netto',
  shippingTime: 'Dostępny · wysyłka w 3 dni',
}

const footer: CmsFooterContent = {
  helpLinks: [],
  worldLinks: [],
  legalLinks: [],
  contact: { email: 'hello@example.com', phone: null, hours: null },
  social: null,
}

// One variant without managed inventory: selected from the start, in stock
const product = {
  id: 'prod_1',
  title: 'Wool coat',
  options: [],
  variants: [
    {
      id: 'variant_1',
      options: [],
      manage_inventory: false,
      calculated_price: {
        calculated_amount: 899,
        original_amount: 899,
        currency_code: 'pln',
      },
    },
  ],
} as unknown as StoreProduct

describe('product page reassurance copy from Payload', () => {
  const fetchProductPageInfo =
    vi.fn<(locale: string) => Promise<CmsProductPageInfo | null>>()
  const fetchFooterContent =
    vi.fn<(locale: string) => Promise<CmsFooterContent | null>>()

  beforeEach(() => {
    vi.clearAllMocks()
    clearNuxtData()
    fetchFooterContent.mockResolvedValue(footer)
    vi.mocked(cmsRepository).mockReturnValue({
      fetchProductPageInfo,
      fetchFooterContent,
    } as unknown as ReturnType<typeof cmsRepository>)
  })

  describe('delivery info', () => {
    const mountDeliveryInfo = () => mountWithCountry(DeliveryInfo, {}, '')

    it('shows the free-shipping, carriers and returns lines from the global', async () => {
      fetchProductPageInfo.mockResolvedValue(pageInfo)

      const wrapper = await mountDeliveryInfo()

      await vi.waitFor(() =>
        expect(wrapper.text()).toContain(pageInfo.freeShipping),
      )
      expect(wrapper.text()).toContain(pageInfo.carriers)
      expect(wrapper.text()).toContain(pageInfo.returns)
      expect(fetchProductPageInfo).toHaveBeenCalledTimes(1)
    })

    it('leaves the three lines out, not stand-in text, without the global', async () => {
      fetchProductPageInfo.mockResolvedValue(null)

      const wrapper = await mountDeliveryInfo()

      await vi.waitFor(() =>
        expect(wrapper.find('a[href^="mailto:"]').exists()).toBe(true),
      )
      expect(wrapper.findAll('p')).toHaveLength(1)
      expect(wrapper.text()).not.toContain('399')
      expect(wrapper.text()).not.toContain(pageInfo.returns)
    })

    it('renders nothing at all without the global and without a contact e-mail', async () => {
      fetchProductPageInfo.mockResolvedValue(null)
      fetchFooterContent.mockResolvedValue(null)

      const wrapper = await mountDeliveryInfo()

      await vi.waitFor(() => expect(fetchFooterContent).toHaveBeenCalled())
      expect(wrapper.find('p').exists()).toBe(false)
      expect(wrapper.find('a').exists()).toBe(false)
    })

    it('keeps the help line independent of the global', async () => {
      fetchProductPageInfo.mockResolvedValue(pageInfo)

      const wrapper = await mountDeliveryInfo()

      await vi.waitFor(() =>
        expect(
          wrapper.find('a[href="mailto:hello@example.com"]').exists(),
        ).toBe(true),
      )
    })
  })

  describe('purchase panel', () => {
    const mountPanel = () => mountWithCountry(PurchasePanel, { product }, '')

    it('shows the price note and the shipping time from the global', async () => {
      fetchProductPageInfo.mockResolvedValue(pageInfo)

      const wrapper = await mountPanel()

      await vi.waitFor(() =>
        expect(wrapper.text()).toContain(pageInfo.priceNote),
      )
      expect(wrapper.find('[role="status"]').text()).toBe(pageInfo.shippingTime)
      expect(wrapper.text()).toContain(pageInfo.freeShipping)
    })

    it('hides the price note and the shipping time when they are left empty', async () => {
      fetchProductPageInfo.mockResolvedValue({
        ...pageInfo,
        priceNote: null,
        shippingTime: null,
      })

      const wrapper = await mountPanel()

      // The required lines render, so the global has loaded
      await vi.waitFor(() =>
        expect(wrapper.text()).toContain(pageInfo.freeShipping),
      )
      expect(wrapper.text()).not.toContain('Cena netto')
      expect(wrapper.find('[role="status"]').text()).toBe('')
    })

    it('shows no copy of the global without it, and still sells the product', async () => {
      fetchProductPageInfo.mockResolvedValue(null)

      const wrapper = await mountPanel()

      await vi.waitFor(() => expect(fetchProductPageInfo).toHaveBeenCalled())
      expect(wrapper.text()).toContain('Wool coat')
      expect(wrapper.text()).not.toContain('VAT')
      expect(wrapper.text()).not.toContain('399')
      expect(wrapper.find('[role="status"]').text()).toBe('')
    })
  })
})

import { defineComponent, h, nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { clearNuxtData, useNuxtApp, useState } from 'nuxt/app'

import HomeCampaign from '~/components/home/campaign.vue'
import HomeCategories from '~/components/home/categories.vue'
import { categoryRepository } from '~/repository/category.repository'
import { cmsRepository } from '~/repository/cms.repository'
import type { BaseRegionCountryWithRegionId } from '~/types/country'
import { cmsCampaignSlidesSchema, cmsCategoryTilesSchema } from '~/types/cms'
import type { CmsCampaignSlides, CmsCategoryTiles } from '~/types/cms'
import type { PreviewState } from '~/types/preview'
import { PREVIEW_STATUS } from '~/types/preview'
import { payloadGlobals } from '~~/tests/fixtures/cms'

// The two first sections of the home page show a skeleton of their final size
// while their Payload global loads (#138), and only then. After loading, a
// `null` renders nothing, as before: the placeholder is not a fallback.

vi.mock('~/repository/cms.repository', () => ({ cmsRepository: vi.fn() }))
vi.mock('~/repository/category.repository', () => ({
  categoryRepository: vi.fn(),
}))

const campaign: CmsCampaignSlides = cmsCampaignSlidesSchema.parse(
  payloadGlobals['campaign-slides'],
)
const tiles: CmsCategoryTiles = cmsCategoryTilesSchema.parse(
  payloadGlobals['category-tiles'],
)

const fetchCampaignSlides =
  vi.fn<(locale: string) => Promise<CmsCampaignSlides | null>>()
const fetchCategoryTiles =
  vi.fn<(locale: string) => Promise<CmsCategoryTiles | null>>()
const listCategories = vi.fn()
const fetchCategoryByHandle = vi.fn()

// A request the test settles by hand, to hold a section in its loading state
const deferred = <T>() => {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

type Mounted = Awaited<ReturnType<typeof mountSuspended>>

// Mounted sections react to the shared preview state, so each test unmounts
// its own
const mounted: Mounted[] = []

const mountSection = async (
  section: typeof HomeCampaign | typeof HomeCategories,
) => {
  const wrapper = await mountSuspended(
    defineComponent({
      setup() {
        useState<BaseRegionCountryWithRegionId | null>('country').value = {
          iso_2: 'pl',
          region_id: 'reg_pl',
        } as BaseRegionCountryWithRegionId

        return () => h(section)
      },
    }),
  )
  mounted.push(wrapper)
  return wrapper
}

const skeleton = (wrapper: Mounted, label: string) =>
  wrapper.find(`[aria-busy="true"][aria-label="${label}"]`)

afterEach(() => {
  mounted.splice(0).forEach((wrapper) => wrapper.unmount())
})

beforeEach(() => {
  vi.clearAllMocks()
  clearNuxtData()
  useState<PreviewState>('preview').value = { status: PREVIEW_STATUS.off }
  useNuxtApp().$i18n.locale.value = 'en'

  vi.mocked(cmsRepository).mockReturnValue({
    fetchCampaignSlides,
    fetchCategoryTiles,
  } as unknown as ReturnType<typeof cmsRepository>)
  listCategories.mockResolvedValue({ product_categories: [] })
  fetchCategoryByHandle.mockImplementation((handle: string) =>
    Promise.resolve({ id: `cat_${handle}`, handle }),
  )
  vi.mocked(categoryRepository).mockReturnValue({
    listCategories,
    fetchCategoryByHandle,
  } as unknown as ReturnType<typeof categoryRepository>)
})

describe.each([
  {
    name: 'HomeCampaign',
    section: HomeCampaign,
    fetcher: fetchCampaignSlides,
    data: campaign,
    label: 'Loading the campaign',
    // what the section renders from the fixture
    content: (wrapper: Mounted) => wrapper.find('h1').text(),
    expected: 'Layers',
  },
  {
    name: 'HomeCategories',
    section: HomeCategories,
    fetcher: fetchCategoryTiles,
    data: tiles,
    label: 'Loading categories',
    content: (wrapper: Mounted) => wrapper.find('h2').text(),
    expected: 'Shop by category',
  },
])('$name', ({ section, fetcher, data, label, content, expected }) => {
  it('shows its skeleton, labelled and busy, while the global loads, then the section', async () => {
    const request = deferred<typeof data | null>()
    fetcher.mockReturnValue(request.promise)

    const wrapper = await mountSection(section)

    const placeholder = skeleton(wrapper, label)
    expect(placeholder.exists()).toBe(true)
    expect(placeholder.attributes('role')).toBe('status')
    // no content, not even a stand-in one
    expect(wrapper.find('h1, h2, a, img').exists()).toBe(false)

    request.resolve(data)
    await flushPromises()

    expect(skeleton(wrapper, label).exists()).toBe(false)
    expect(content(wrapper)).toContain(expected)
  })

  it('keeps the animated blocks out of the accessibility tree', async () => {
    fetcher.mockReturnValue(deferred<typeof data | null>().promise)

    const wrapper = await mountSection(section)

    const blocks = wrapper.findAll('[aria-label="loading"]')
    expect(blocks.length).toBeGreaterThan(0)
    expect(
      blocks.every((block) => block.attributes('aria-hidden') === 'true'),
    ).toBe(true)
    // square, like the design, and still for visitors who ask for less motion
    expect(
      blocks.every(
        (block) =>
          block.classes().includes('rounded-none') &&
          block.classes().includes('motion-reduce:animate-none'),
      ),
    ).toBe(true)
  })

  it('renders nothing, and no skeleton, once the global loaded as null', async () => {
    fetcher.mockResolvedValue(null)

    const wrapper = await mountSection(section)
    await flushPromises()

    expect(skeleton(wrapper, label).exists()).toBe(false)
    expect(wrapper.find('section').exists()).toBe(false)
    expect(wrapper.find('[aria-busy]').exists()).toBe(false)
  })

  it('renders nothing, and no skeleton, when the request failed', async () => {
    fetcher.mockRejectedValue(new Error('boom'))

    const wrapper = await mountSection(section)
    await flushPromises()

    expect(skeleton(wrapper, label).exists()).toBe(false)
    expect(wrapper.find('section').exists()).toBe(false)
  })

  it('keeps the section when the status goes back to pending with the data kept (preview key change)', async () => {
    fetcher.mockResolvedValue(data)
    const wrapper = await mountSection(section)
    await flushPromises()
    expect(content(wrapper)).toContain(expected)

    // The preview starts after hydration: the key becomes `<key>:preview`,
    // the status is pending again until the draft arrives
    const callsBefore = fetcher.mock.calls.length
    const draft = deferred<typeof data | null>()
    fetcher.mockReturnValue(draft.promise)
    useState<PreviewState>('preview').value = {
      status: PREVIEW_STATUS.active,
      token: 'token',
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    }
    await nextTick()
    await nextTick()

    expect(fetcher).toHaveBeenCalledTimes(callsBefore + 1)
    expect(skeleton(wrapper, label).exists()).toBe(false)
    expect(content(wrapper)).toContain(expected)

    draft.resolve(data)
    await flushPromises()
    expect(content(wrapper)).toContain(expected)
  })
})

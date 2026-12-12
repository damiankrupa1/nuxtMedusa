import { expect, test } from '~~/tests/e2e/support/fixtures'
import { testData } from '~~/tests/e2e/support/test-data'
import { payloadGlobals } from '~~/tests/fixtures/cms'

// #138: the campaign and the category tiles show a skeleton of their final
// size while their Payload global loads, so the new arrivals below don't jump.
// Needs a Medusa with the e2e seed like the other home specs; the editorial
// text comes from the local Payload stub.
const country = testData.countries.primary
const home = `/${country}`
// The primary country renders in Polish (i18n/locales/pl.json:
// pages.home.campaign.loading, pages.home.categories.loading,
// pages.home.newArrivals.heading)
const campaignLoading = 'Ładowanie kampanii'
const categoriesLoading = 'Ładowanie kategorii'
const newArrivalsHeading = 'Nowe, ale na długo.'
const storeName = 'Fashion'

test.describe('home page CMS skeletons', { tag: '@medusa' }, () => {
  test('hold the place of the delayed sections, which then replace them without moving the new arrivals', async ({
    page,
    gotoHydrated,
  }) => {
    let release!: () => void
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })

    try {
      // Delay the two globals; the browser reaches them through /api/cms only
      await Promise.all(
        ['campaign-slides', 'category-tiles'].map((slug) =>
          page.route(`**/api/cms/${slug}*`, async (route) => {
            await gate
            await route.continue()
          }),
        ),
      )

      // Client-side navigation to the home (the header's store name), so the
      // sections are fetched in the browser, not in a server render
      await gotoHydrated(`/${country}/store`)
      await page
        .getByRole('link', { name: storeName, exact: true })
        .first()
        .click()
      await expect(page).toHaveURL(new RegExp(`${home}/?$`))

      const campaignSkeleton = page.getByRole('status', {
        name: campaignLoading,
      })
      const categoriesSkeleton = page.getByRole('status', {
        name: categoriesLoading,
      })
      await expect(campaignSkeleton).toBeVisible()
      await expect(categoriesSkeleton).toBeVisible()
      await expect(campaignSkeleton).toHaveAttribute('aria-busy', 'true')
      // No stand-in content while loading
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(0)

      const arrivals = page.getByRole('heading', { name: newArrivalsHeading })
      await expect(arrivals).toBeVisible()
      const before = await arrivals.boundingBox()

      release()

      const slide = payloadGlobals['campaign-slides'].slides[0]
      await expect(
        page.getByRole('heading', {
          level: 1,
          name: new RegExp(`${slide.headlineLine1}\\s*${slide.headlineLine2}`),
        }),
      ).toBeVisible()
      await expect(
        page.getByRole('heading', {
          name: payloadGlobals['category-tiles'].heading,
        }),
      ).toBeVisible()
      await expect(campaignSkeleton).toHaveCount(0)
      await expect(categoriesSkeleton).toHaveCount(0)

      // The skeletons have the sections' size: what is below stays put (a
      // pixel or two of rounding aside)
      const after = await arrivals.boundingBox()
      expect(before).not.toBeNull()
      expect(after).not.toBeNull()
      expect(Math.abs((after?.y ?? 0) - (before?.y ?? 0))).toBeLessThan(3)
    } finally {
      release()
    }
  })

  test('are not in the server render the CDN shares', async ({ request }) => {
    const response = await request.get(home)
    const html = await response.text()

    expect(response.status()).toBe(200)
    expect(html).toContain(payloadGlobals['category-tiles'].heading)
    expect(html).not.toContain(campaignLoading)
    expect(html).not.toContain(categoriesLoading)
  })
})

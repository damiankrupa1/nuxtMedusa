import type { Page } from '@playwright/test'

import { expect, test } from '~~/tests/e2e/support/fixtures'
import { testData } from '~~/tests/e2e/support/test-data'

// The storefront's keyboard focus is the `focus-ring` utility. Nuxt UI's inputs
// carry `focus:outline-none`, which used to win over it: the outline was drawn
// with style `none`, so the newsletter and search inputs showed no focus at
// all (WCAG 2.4.7). A unit test can't see the cascade, so this reads the
// computed style in the real build. It needs no Medusa.
const search = `/${testData.countries.primary}/search`

async function focusedOutline(page: Page) {
  return page.evaluate(() => {
    const style = getComputedStyle(document.activeElement as Element)
    return { style: style.outlineStyle, width: style.outlineWidth }
  })
}

test.describe('keyboard focus is visible', () => {
  test('on the search input', async ({ gotoHydrated, page }) => {
    await gotoHydrated(search)
    await page.locator('main input').first().focus()

    expect(await focusedOutline(page)).toEqual({ style: 'solid', width: '2px' })
  })

  test('on the newsletter input', async ({ gotoHydrated, page }) => {
    await gotoHydrated(search)
    await page.getByRole('textbox', { name: /mail/i }).first().focus()

    expect(await focusedOutline(page)).toEqual({ style: 'solid', width: '2px' })
  })
})

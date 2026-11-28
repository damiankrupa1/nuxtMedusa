import type { Page } from '@playwright/test'
import {
  addToCart,
  chooseDelivery,
  choosePayment,
  fillAddressStep,
  newGuestCustomer,
  placeOrderButton,
  waitForConfirmation,
} from '~~/tests/e2e/support/checkout'
import { expect, test } from '~~/tests/e2e/support/fixtures'
import { trackPageErrors } from '~~/tests/e2e/support/page-errors'
import { testData } from '~~/tests/e2e/support/test-data'

// The account's sections (#123, #124): "My details" and the order list. They
// need the real Medusa (a customer, a session, an order), so they are
// `@medusa`. Copy is the primary country's (i18n/locales/pl.json,
// pages.account.*).
const country = testData.countries.primary
const { shirt } = testData.products
const delivery = testData.shippingOptions.standard
const payment = testData.paymentProviders.manual

const copy = {
  signIn: 'Zaloguj się',
  detailsTab: 'Moje dane',
  ordersTab: 'Zamówienia',
  noOrders: 'Nie masz jeszcze zamówień',
  save: 'Zapisz zmiany',
  saved: 'Twoje dane zostały zapisane.',
  firstName: 'Imię',
  orderNumber: /Zamówienie nr \d+/,
  backToOrders: 'Wszystkie zamówienia',
}

// A customer of its own with a session: page.request shares the browser
// context's cookies, so the HttpOnly session cookie it gets goes with the page
async function registerCustomer(page: Page, prefix: string) {
  const customer = newGuestCustomer(prefix)
  const registered = await page.request.post('/api/customers/register', {
    data: {
      first_name: customer.firstName,
      last_name: customer.lastName,
      email: customer.email,
      password: 'e2e-password',
    },
  })
  expect(registered.status()).toBe(200)
  return customer
}

test.describe('account sections', { tag: '@medusa' }, () => {
  ;['account', 'account/orders'].forEach((path) => {
    test(`a visitor without a session gets the sign-in form on /${path}`, async ({
      page,
      gotoHydrated,
    }) => {
      await gotoHydrated(`/${country}/${path}`)

      await expect(
        page.getByRole('button', { name: copy.signIn }),
      ).toBeVisible()
      await expect(page.getByText(copy.noOrders)).toHaveCount(0)
    })
  })

  test('the sections are reachable from each other and stay noindex', async ({
    page,
    gotoHydrated,
  }) => {
    const { errors } = trackPageErrors(page)
    await registerCustomer(page, 'sections')

    await gotoHydrated(`/${country}/account`)
    const nav = page.getByRole('navigation', { name: 'Sekcje konta' })
    await expect(
      nav.getByRole('link', { name: copy.detailsTab }),
    ).toHaveAttribute('aria-current', 'page')

    await nav.getByRole('link', { name: copy.ordersTab }).click()
    await expect(page).toHaveURL(new RegExp(`/${country}/account/orders$`))
    await expect(
      nav.getByRole('link', { name: copy.ordersTab }),
    ).toHaveAttribute('aria-current', 'page')
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      'content',
      /noindex/,
    )

    await nav.getByRole('link', { name: copy.detailsTab }).click()
    await expect(page).toHaveURL(new RegExp(`/${country}/account$`))
    expect(errors()).toEqual([])
  })

  test('a customer without orders sees the empty list', async ({
    page,
    gotoHydrated,
  }) => {
    await registerCustomer(page, 'no-orders')

    await gotoHydrated(`/${country}/account/orders`)

    await expect(page.getByText(copy.noOrders)).toBeVisible()
  })

  test('editing the name is saved and survives a reload', async ({
    page,
    gotoHydrated,
  }) => {
    const customer = await registerCustomer(page, 'edit-details')
    const main = page.getByRole('main')
    const firstName = () =>
      main.getByRole('textbox', { name: copy.firstName, exact: true })

    await gotoHydrated(`/${country}/account`)
    await expect(firstName()).toHaveValue(customer.firstName)

    await firstName().fill('Zofia')
    await main.getByRole('button', { name: copy.save }).click()
    await expect(main.getByText(copy.saved)).toBeVisible()

    await page.reload()
    await expect(firstName()).toHaveValue('Zofia')
  })

  test('an order placed with the account e-mail is listed and opens', async ({
    page,
    gotoHydrated,
  }) => {
    const { errors } = trackPageErrors(page)
    const account = await registerCustomer(page, 'with-order')
    await addToCart(page, gotoHydrated, { country, product: shirt, size: 'M' })

    await gotoHydrated(`/${country}/checkout`)
    await fillAddressStep(page, account)
    await chooseDelivery(page, delivery.name)
    await choosePayment(page, payment.label)
    await placeOrderButton(page).click()
    const orderId = await waitForConfirmation(page, country)

    await gotoHydrated(`/${country}/account/orders`)
    const row = page.getByRole('link', { name: copy.orderNumber })
    await expect(row).toHaveCount(1)
    await expect(row).toContainText('Produkty: 1')
    await row.click()

    await expect(page).toHaveURL(
      new RegExp(`/${country}/account/orders/${orderId}$`),
    )
    await expect(page.getByRole('main')).toContainText(shirt.title)
    await page.getByRole('link', { name: copy.backToOrders }).click()
    await expect(page).toHaveURL(new RegExp(`/${country}/account/orders$`))
    expect(errors()).toEqual([])
  })

  test("another customer's order is a 404, not its content", async ({
    page,
    browser,
    gotoHydrated,
  }) => {
    // An order of the first customer...
    const owner = await registerCustomer(page, 'owner')
    await addToCart(page, gotoHydrated, { country, product: shirt, size: 'M' })
    await gotoHydrated(`/${country}/checkout`)
    await fillAddressStep(page, owner)
    await chooseDelivery(page, delivery.name)
    await choosePayment(page, payment.label)
    await placeOrderButton(page).click()
    const orderId = await waitForConfirmation(page, country)

    // ...is not visible to a second one, on its own browser context
    const other = await browser.newContext()
    const otherPage = await other.newPage()
    await registerCustomer(otherPage, 'other')
    const response = await otherPage.goto(
      `/${country}/account/orders/${orderId}`,
    )

    expect(response?.status()).toBe(404)
    await expect(otherPage.getByText(shirt.title)).toHaveCount(0)
    await other.close()
  })
})

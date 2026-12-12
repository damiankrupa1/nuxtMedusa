<script lang="ts" setup>
import type { StoreOrder } from '@medusajs/types'

// The body of an order that is shared by the confirmation page (right after
// checkout) and the account's order page: the items, the totals, the delivery
// and the payment. What differs (the "thank you" heading, the help links, the
// breadcrumb) stays with the page.
const { order } = defineProps<{
  order: StoreOrder
}>()

const countries = await useCountries()

function getCountryName(countryCode?: string) {
  if (!countryCode) return
  return countries.value?.find((country) => country.iso_2 === countryCode)
    ?.display_name
}

const paymentMethod = computed(
  () => order.payment_collections?.[0]?.payments?.[0],
)
const paymentProvider = computed(() =>
  providers.find(({ id }) => id === paymentMethod.value?.provider_id),
)
const paymentDate = computed(() => {
  if (!paymentMethod.value?.created_at) return
  return new Date(paymentMethod.value?.created_at).toDateString()
})
</script>

<template>
  <div class="flex flex-col gap-4">
    <AppHeading as="h2">
      {{ $t('pages.orderConfirmed.summary') }}
    </AppHeading>
    <USeparator />
    <OrderTableWrapper :order="order" is-preview />
    <CartTotals :cart="order" />
    <AppHeading as="h2">
      {{ $t('pages.orderConfirmed.delivery') }}
    </AppHeading>
    <div class="flex items-start gap-x-1 w-full text-sm">
      <div class="flex flex-col w-1/3">
        <div class="font-semibold text-black mb-1">
          {{ $t('pages.orderConfirmed.shippingAddress') }}
        </div>
        <div>
          {{ order.shipping_address?.first_name }}
          {{ order.shipping_address?.last_name }}
        </div>
        <div>
          {{ order.shipping_address?.address_1 }}
          {{ order.shipping_address?.address_2 }}
        </div>
        <div>
          {{ order.shipping_address?.postal_code }},
          {{ order.shipping_address?.city }}
        </div>
        <div>
          {{ getCountryName(order.shipping_address?.country_code) }}
        </div>
      </div>

      <div class="flex flex-col w-1/3">
        <div class="font-semibold text-black mb-1">
          {{ $t('pages.orderConfirmed.contact') }}
        </div>
        <div>
          {{ order.shipping_address?.phone }}
        </div>
        <div>
          {{ order.email }}
        </div>
      </div>

      <div class="flex flex-col w-1/3">
        <div class="font-semibold text-black mb-1">
          {{ $t('pages.orderConfirmed.method') }}
        </div>
        <div>
          {{ order.shipping_methods?.at(-1)?.name }}
          (<StoreLocalizedPrice
            :amount="order.shipping_methods?.at(-1)?.amount"
            :currency-code="order?.currency_code"
          />)
        </div>
      </div>
    </div>
    <USeparator />
    <AppHeading as="h2">
      {{ $t('pages.orderConfirmed.payment') }}
    </AppHeading>
    <div class="flex items-start gap-x-1 w-full text-sm">
      <div class="flex flex-col w-1/3">
        <div class="font-semibold text-black mb-1">
          {{ $t('pages.orderConfirmed.paymentMethod') }}
        </div>
        <div>
          {{ paymentProvider?.label }}
        </div>
      </div>
      <div class="flex flex-col w-2/3">
        <div class="font-semibold text-black mb-1">
          {{ $t('pages.orderConfirmed.paymentDetails') }}
        </div>
        <div class="flex gap-2 items-center">
          <div
            class="flex items-center h-7 w-fit p-2 bg-neutral-50 rounded-lg border border-neutral-200"
          >
            <UIcon
              :name="paymentProvider?.icon || 'i-lucide-credit-card'"
              class="size-5"
            />
          </div>
          <div class="flex gap-1">
            <StoreLocalizedPrice
              :amount="paymentMethod?.amount"
              :currency-code="order?.currency_code"
            />
            <span>{{ $t('pages.orderConfirmed.paidAt') }}</span>
            <span>{{ paymentDate }}</span>
          </div>
        </div>
      </div>
    </div>
    <USeparator />
  </div>
</template>

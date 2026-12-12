<script setup lang="ts">
import { useFetchCustomerOrder } from '~/composables/customer'
import { formatOrderDate, getOrderStatusKey } from '~/utils/order'

// One of the signed-in customer's orders (#123). It is the customer's own
// order only: the server asks Medusa for it with the customer's token, so an
// id that is someone else's or doesn't exist is a 404, the same for both.
const { t, locale } = useI18n()
const route = useRoute('countryCode-account-orders-orderId')

const { data: order, status } = await useFetchCustomerOrder(
  route.params.orderId,
)
useNotFoundWhenMissing(order, status, 'Order not found')

useSeoMeta({
  title: () =>
    t('pages.account.orders.number', { number: order.value?.display_id ?? '' }),
  robots: 'noindex',
})
</script>

<template>
  <section v-if="order" aria-labelledby="account-order-heading">
    <AppLink
      :to="{ name: 'countryCode-account-orders' }"
      class="text-xs text-color-ink underline underline-offset-2 hover:no-underline"
    >
      <span aria-hidden="true">←</span>
      {{ $t('pages.account.orders.back') }}
    </AppLink>

    <div
      class="mt-6 flex flex-col gap-3 border-b border-color-line pb-6 sm:flex-row sm:items-end sm:justify-between"
    >
      <div class="flex flex-col gap-1">
        <h2 id="account-order-heading" class="text-base text-color-ink">
          {{ $t('pages.account.orders.number', { number: order.display_id }) }}
        </h2>
        <p class="text-[11px] leading-normal text-color-muted">
          {{ $t('pages.orderConfirmed.orderDate') }}
          {{ formatOrderDate(order.created_at, locale) }}
        </p>
      </div>
      <span
        class="self-start border border-color-line px-2.5 py-1 text-[10px] text-color-ink"
      >
        {{ $t(`pages.account.orders.status.${getOrderStatusKey(order)}`) }}
      </span>
    </div>

    <OrderDetails :order="order" class="pt-8" />

    <div class="mt-6">
      <div class="text-sm font-semibold text-black">
        {{ $t('pages.orderConfirmed.needHelp') }}
      </div>
      <ul class="my-2 flex flex-col gap-y-2">
        <li>
          <AppLink to="/contact" class="text-sm text-black">
            {{ $t('pages.orderConfirmed.contactUs') }}
          </AppLink>
        </li>
        <li>
          <AppLink to="/contact" class="text-sm text-black">
            {{ $t('pages.orderConfirmed.returnExchanges') }}
          </AppLink>
        </li>
      </ul>
    </div>
  </section>
  <div v-else class="text-sm text-color-muted" aria-busy="true">
    {{ $t('pages.account.orders.loading') }}
  </div>
</template>

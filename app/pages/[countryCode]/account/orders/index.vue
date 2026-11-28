<script setup lang="ts">
import { useFetchCustomerOrders } from '~/composables/customer'
import { CUSTOMER_ORDERS_DEFAULT_LIMIT } from '~/types/order'
import {
  formatOrderDate,
  getOrderItemCount,
  getOrderStatusKey,
} from '~/utils/order'

// The signed-in customer's orders, newest first, a page at a time (#123).
// The account's frame (account.vue) has already shown the sign-in form to a
// visitor without a session. The page number is the `?page=` query, like the
// store's.
const { t, locale } = useI18n()
const { pageNumber } = useFilters()
const { country } = useCountry()

const orderLink = (orderId: string) =>
  toCountryLink(
    { name: 'countryCode-account-orders-orderId', params: { orderId } },
    country.value?.iso_2,
  )

const { data, status, error, refresh } = useFetchCustomerOrders(pageNumber)

const orders = computed(() => data.value?.orders ?? [])
const count = computed(() => data.value?.count ?? 0)

const isLoading = computed(
  () => !data.value && (status.value === 'idle' || status.value === 'pending'),
)
const hasFailed = computed(() => !data.value && !!error.value)
const isEmpty = computed(
  () => !!data.value && count.value === 0 && orders.value.length === 0,
)

useSeoMeta({ title: t('pages.account.orders.title'), robots: 'noindex' })
</script>

<template>
  <section aria-labelledby="account-orders-heading">
    <div
      class="flex items-baseline justify-between gap-4 border-b border-color-line pb-6"
    >
      <h2 id="account-orders-heading" class="text-base text-color-ink">
        {{ $t('pages.account.orders.title') }}
        <template v-if="data">({{ count }})</template>
      </h2>
      <p class="text-[11px] leading-normal text-color-muted">
        {{ $t('pages.account.orders.sort') }}
        <span class="text-color-ink">{{
          $t('pages.account.orders.sortRecent')
        }}</span>
      </p>
    </div>

    <ul
      v-if="isLoading"
      class="flex flex-col"
      :aria-label="$t('pages.account.orders.loading')"
      aria-busy="true"
    >
      <li
        v-for="n in 3"
        :key="n"
        class="flex flex-col gap-3 border-b border-color-line py-6"
      >
        <USkeleton class="h-4 w-1/3 rounded-none" />
        <USkeleton class="h-3 w-1/4 rounded-none" />
      </li>
    </ul>

    <div v-else-if="hasFailed" class="flex flex-col items-start gap-4 pt-8">
      <AppStatusMessage
        type="error"
        :message="$t('pages.account.orders.error')"
      />
      <AppButtonPrimary @click="refresh()">
        {{ $t('pages.account.orders.retry') }}
      </AppButtonPrimary>
    </div>

    <div
      v-else-if="isEmpty"
      class="flex flex-col items-center gap-4 py-12 text-center"
    >
      <UIcon name="i-lucide-package" class="size-8 text-color-muted" />
      <p class="font-serif text-[32px] leading-tight text-color-ink">
        {{ $t('pages.account.orders.empty.title') }}
      </p>
      <p class="max-w-[420px] text-[13px] leading-[1.7] text-color-muted">
        {{ $t('pages.account.orders.empty.text') }}
      </p>
      <AppButtonPrimary to="/store" trailing-icon="i-lucide-arrow-right">
        {{ $t('pages.account.orders.empty.link') }}
      </AppButtonPrimary>
    </div>

    <template v-else>
      <ul class="flex flex-col">
        <li
          v-for="order in orders"
          :key="order.id"
          class="border-b border-color-line"
        >
          <NuxtLink
            :to="orderLink(order.id)"
            class="group flex flex-col gap-3 py-6 outline-offset-2 focus-visible:outline-2 focus-visible:outline-(--color-ink) sm:flex-row sm:items-center sm:justify-between sm:gap-8"
          >
            <span class="flex min-w-0 flex-col gap-1">
              <span class="text-sm text-color-ink">
                {{
                  $t('pages.account.orders.number', {
                    number: order.display_id,
                  })
                }}
              </span>
              <span class="text-[11px] leading-normal text-color-muted">
                {{ formatOrderDate(order.created_at, locale) }}
                ·
                {{
                  $t('pages.account.orders.items', {
                    count: getOrderItemCount(order),
                  })
                }}
              </span>
            </span>

            <span
              class="flex items-center justify-between gap-6 sm:justify-end"
            >
              <span
                class="border border-color-line px-2.5 py-1 text-[10px] text-color-ink"
              >
                {{
                  $t(`pages.account.orders.status.${getOrderStatusKey(order)}`)
                }}
              </span>
              <span class="text-sm text-color-ink">
                <StoreLocalizedPrice
                  :amount="order.total"
                  :currency-code="order.currency_code"
                />
              </span>
              <span
                class="text-xs text-color-ink underline underline-offset-2 group-hover:no-underline"
              >
                {{ $t('pages.account.orders.view') }}
                <span aria-hidden="true">→</span>
              </span>
            </span>
          </NuxtLink>
        </li>
      </ul>

      <div
        v-if="count > CUSTOMER_ORDERS_DEFAULT_LIMIT"
        class="flex justify-end pt-8"
      >
        <UPagination
          v-model:page="pageNumber"
          active-color="neutral"
          :items-per-page="CUSTOMER_ORDERS_DEFAULT_LIMIT"
          :total="count"
        />
      </div>
    </template>
  </section>
</template>

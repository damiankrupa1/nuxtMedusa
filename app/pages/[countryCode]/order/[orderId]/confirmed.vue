<script lang="ts" setup>
import { useFetchOrder } from '~/composables/order'

const route = useRoute('countryCode-order-orderId-confirmed')

const orderId = computed(() => route.params.orderId)

const { data: order } = await useFetchOrder(orderId.value)

const { t } = useI18n()

useSeoMeta({
  title: t('pages.orderConfirmed.title'),
  robots: 'noindex',
})
</script>

<template>
  <UContainer
    class="flex flex-col justify-center items-center gap-y-10 max-w-4xl h-full w-full py-6"
  >
    <div
      v-if="order"
      class="flex flex-col gap-4 max-w-4xl h-full bg-white w-full py-10"
    >
      <AppHeading as="h1" class="flex flex-col gap-y-3">
        <div>{{ $t('pages.orderConfirmed.thankYou') }}</div>
        <div>{{ $t('pages.orderConfirmed.orderPlaced') }}</div>
      </AppHeading>
      <div class="text-sm text-black flex flex-col gap-y-2">
        <p>
          {{ $t('pages.orderConfirmed.confirmationSentTo') }}
          <span class="font-semibold">{{ order?.email }}</span>
        </p>
        <p>
          {{ $t('pages.orderConfirmed.orderDate') }}
          {{ new Date(order.created_at).toDateString() }}
        </p>
        <p class="text-blue-500">
          {{ $t('pages.orderConfirmed.orderNumber') }} {{ order.id }}
        </p>
      </div>
      <OrderDetails :order="order" />
      <div class="mt-6">
        <div class="font-semibold text-sm text-black">
          {{ $t('pages.orderConfirmed.needHelp') }}
        </div>
        <ul class="my-2 gap-y-2 flex flex-col">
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
    </div>
    <div v-else>{{ $t('pages.orderConfirmed.loading') }}</div>
  </UContainer>
</template>

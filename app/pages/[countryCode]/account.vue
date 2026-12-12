<script setup lang="ts">
import { useFetchCustomer, useLogoutCustomer } from '~/composables/customer'

// The account's frame (#123, #124): the sign-in form for a visitor without a
// session, otherwise the heading, the sections' navigation and the section
// itself (a nested route: `account/index.vue` My details, `account/orders`).
// Per visitor and never `cdnCache`; `noindex` here covers every section.
definePageMeta({
  layout: 'default',
})

const { t } = useI18n()
const route = useRoute()

useHead({
  title: t('pages.account.title'),
  meta: [
    { name: 'description', content: t('pages.account.description') },
    { name: 'robots', content: 'noindex' },
  ],
})

const mode = ref<'signin' | 'register'>('signin')

const { status, data: customerData } = useFetchCustomer()
const { mutate: logout } = useLogoutCustomer()
const customer = computed(() => customerData.value?.customer ?? null)
// The spinner is for the first answer only (`!customerData` in the template).
// Saving the details, like any refresh of `customer`, sets the status to
// pending again, and swapping the section for the spinner then would unmount
// it and lose its state, such as the "saved" message.

const detailsLink = useCountryLink({ name: 'countryCode-account' })
const ordersLink = useCountryLink({ name: 'countryCode-account-orders' })

// "Orders" stays the active section on an order's own page
const isOrdersSection = computed(() =>
  String(route.name).startsWith('countryCode-account-orders'),
)

const sections = computed(() => [
  {
    id: 'details',
    label: t('pages.account.tabs.details'),
    to: detailsLink.value,
    active: !isOrdersSection.value,
  },
  {
    id: 'orders',
    label: t('pages.account.tabs.orders'),
    to: ordersLink.value,
    active: isOrdersSection.value,
  },
])
</script>

<template>
  <UContainer v-if="status === 'pending' && !customerData" class="py-32">
    <div class="min-h-[40vh] flex items-center justify-center text-center">
      <div>
        <UIcon
          name="i-heroicons-arrow-path"
          class="animate-spin h-8 w-8 mx-auto mb-4"
        />
        <p>{{ $t('pages.account.loading') }}</p>
      </div>
    </div>
  </UContainer>

  <div v-else-if="customer">
    <UContainer class="pt-[26px]">
      <nav
        :aria-label="$t('pages.account.breadcrumb')"
        class="flex items-center gap-2.5 text-[10px]"
      >
        <AppLink to="/" class="text-color-muted">
          {{ $t('app.header.home') }}
        </AppLink>
        <span class="text-color-muted" aria-hidden="true">/</span>
        <span class="text-color-muted" aria-current="page">
          {{ $t('pages.account.heading') }}
        </span>
      </nav>

      <div
        class="flex flex-col gap-6 pb-10 pt-8 sm:flex-row sm:items-end sm:justify-between"
      >
        <AppSectionIntro
          as="h1"
          size="lg"
          :eyebrow="$t('pages.account.eyebrow')"
          :heading="$t('pages.account.heading')"
        >
          {{ $t('pages.account.signedInAs') }}
          <span class="text-color-ink">{{ customer.email }}</span>
        </AppSectionIntro>

        <AppButtonPrimary class="self-start" @click="logout">
          {{ $t('pages.account.signOut') }}
        </AppButtonPrimary>
      </div>
    </UContainer>

    <UContainer class="pb-16">
      <div
        class="flex flex-col gap-8 border-t border-color-line pt-8 lg:flex-row lg:gap-16"
      >
        <nav
          :aria-label="$t('pages.account.navLabel')"
          class="lg:w-[220px] lg:shrink-0"
        >
          <ul class="flex gap-6 text-[13px] lg:flex-col lg:gap-3">
            <li v-for="section in sections" :key="section.id">
              <NuxtLink
                v-if="section.to"
                :to="section.to"
                :aria-current="section.active ? 'page' : undefined"
                class="underline-offset-4 outline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-(--color-ink)"
                :class="
                  section.active
                    ? 'font-medium text-color-ink underline'
                    : 'text-color-muted'
                "
              >
                {{ section.label }}
              </NuxtLink>
            </li>
          </ul>
        </nav>

        <div class="min-w-0 max-w-[720px] flex-1">
          <NuxtPage />
        </div>
      </div>
    </UContainer>
  </div>

  <UContainer v-else class="py-32">
    <div class="min-h-[40vh] flex items-center justify-center">
      <Transition name="fade" mode="out-in">
        <AuthSigninForm
          v-if="mode === 'signin'"
          :key="'signin'"
          @switch-to-register="mode = 'register'"
        />

        <AuthRegisterForm
          v-else
          :key="'register'"
          @switch-to-signin="mode = 'signin'"
        />
      </Transition>
    </div>
  </UContainer>
</template>

<style scoped>
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.15s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>

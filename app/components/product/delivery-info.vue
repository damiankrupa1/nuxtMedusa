<script setup lang="ts">
// The free-shipping, carriers and returns lines are Payload copy
// (ProductPageInfo, #127), so the free-shipping threshold is written in one
// place. No static fallback: without the global they are left out. The page
// renders the same for every visitor, so it stays cacheable.
//
// The help line is a mailto: link to the footer contact e-mail (the owner
// kept it, a contact page can come later, #59). It needs an address, which
// only Payload has; without one the line is left out, like the footer's
// contact block.
const { data: pageInfo } = useFetchProductPageInfo()
const { data: footer } = useFetchFooterContent()
const email = computed(() => footer.value?.contact?.email ?? null)
</script>

<template>
  <div
    v-if="pageInfo || email"
    class="flex flex-col border-t border-color-line pt-5"
  >
    <template v-if="pageInfo">
      <p class="text-xs leading-[1.5] text-color-ink">
        {{ pageInfo.freeShipping }}
      </p>
      <p class="mt-1.5 text-[11px] leading-[1.5] text-color-muted">
        {{ pageInfo.carriers }}
      </p>
      <p class="mt-5 text-xs leading-[1.5] text-color-ink">
        {{ pageInfo.returns }}
      </p>
    </template>
    <p
      v-if="email"
      class="text-[11px] leading-[1.5] text-color-muted"
      :class="pageInfo ? 'mt-6' : ''"
    >
      {{ $t('product.delivery.help') }}
      <a
        :href="`mailto:${email}`"
        class="underline underline-offset-2 outline-offset-2 hover:text-color-ink focus-visible:outline-2 focus-visible:outline-(--color-ink)"
      >
        {{ $t('product.delivery.helpLink') }}
      </a>
    </p>
  </div>
</template>

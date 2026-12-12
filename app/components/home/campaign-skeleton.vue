<script setup lang="ts">
// Placeholder with the final size of HomeCampaign while its Payload global
// loads (#138). Not a fallback: HomeCampaign shows it only while there is no
// data and the request is in flight, and renders nothing for a loaded `null`.
// Keep the outer sizes, paddings and gaps in step with HomeCampaign. Below
// `lg` its height follows the content, so the blocks below stand in for the
// text column's lines (headline 2 x 45/56px at 48/60px type, three lines of
// copy, the 48px buttons).
</script>

<template>
  <section
    role="status"
    aria-busy="true"
    :aria-label="$t('pages.home.campaign.loading')"
    class="flex flex-col lg:h-[676px] lg:flex-row"
  >
    <div
      class="flex flex-col justify-between gap-10 bg-color-sand px-6 py-10 lg:w-[610px] lg:shrink-0 lg:px-16 lg:py-[54px]"
    >
      <div class="flex items-start justify-between">
        <USkeleton aria-hidden="true" class="h-3 w-24 rounded-none" />
        <USkeleton aria-hidden="true" class="h-3 w-16 rounded-none" />
      </div>

      <div class="flex flex-col gap-6 lg:gap-[26px]">
        <div class="flex flex-col gap-2">
          <USkeleton
            aria-hidden="true"
            class="h-[41px] w-4/5 rounded-none sm:h-[52px] lg:h-[78px]"
          />
          <USkeleton
            aria-hidden="true"
            class="h-[41px] w-2/3 rounded-none sm:h-[52px] lg:h-[78px]"
          />
        </div>
        <USkeleton
          aria-hidden="true"
          class="h-[72px] w-full max-w-[370px] rounded-none"
        />
        <div class="flex items-center gap-6">
          <USkeleton aria-hidden="true" class="h-12 w-44 rounded-none" />
          <USkeleton aria-hidden="true" class="h-6 w-32 rounded-none" />
        </div>
      </div>

      <div class="flex items-center justify-between">
        <USkeleton aria-hidden="true" class="h-3 w-40 rounded-none" />
        <USkeleton aria-hidden="true" class="h-5 w-28 rounded-none" />
      </div>
    </div>

    <div class="relative min-h-[420px] flex-1 lg:min-h-0">
      <USkeleton aria-hidden="true" class="size-full rounded-none" />
    </div>
  </section>
</template>

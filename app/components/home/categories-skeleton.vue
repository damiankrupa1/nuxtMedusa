<script setup lang="ts">
// Placeholder with the final size of HomeCategories while its Payload global
// loads (#138); shown only while there is no data and the request is in
// flight, see HomeCategories. Keep the outer sizes, paddings and gaps in step
// with it. The real section has as many cards as the CMS lists; four is the
// design's grid. A card has no gap between image, title and subtitle (398px):
// the real card's `gap-[18px]` lands on AppLink's wrapper `<span>`, whose
// only child is the link, so it adds nothing.
</script>

<template>
  <section
    role="status"
    aria-busy="true"
    :aria-label="$t('pages.home.categories.loading')"
    class="flex flex-col gap-8 px-6 py-16 md:px-16 md:py-[88px]"
  >
    <div
      class="flex flex-col items-start justify-between gap-6 md:flex-row md:items-end"
    >
      <div class="flex w-full flex-col gap-3 md:w-auto">
        <div class="flex h-[15px] items-center">
          <USkeleton aria-hidden="true" class="h-2.5 w-40 rounded-none" />
        </div>
        <USkeleton
          aria-hidden="true"
          class="h-[37.8px] w-4/5 rounded-none md:h-[50.4px] md:w-[360px]"
        />
      </div>
      <USkeleton
        aria-hidden="true"
        class="h-[66px] w-full max-w-[320px] rounded-none"
      />
    </div>

    <div class="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
      <div v-for="n in 4" :key="n" class="flex flex-col">
        <USkeleton aria-hidden="true" class="h-[340px] w-full rounded-none" />
        <div class="flex h-[42px] items-center">
          <USkeleton aria-hidden="true" class="h-7 w-2/3 rounded-none" />
        </div>
        <div class="flex h-4 items-center">
          <USkeleton aria-hidden="true" class="h-3 w-1/2 rounded-none" />
        </div>
      </div>
    </div>
  </section>
</template>

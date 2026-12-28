<template>
  <UModal
    :title="$t('product.sizeGuide.title')"
    :description="$t('product.sizeGuide.description')"
  >
    <button
      type="button"
      class="cursor-pointer copy-note link-underline-muted focus-ring"
    >
      {{ $t('product.sizeGuide.link') }}
    </button>

    <!-- The table (a #58 mock) is shared with the size guide page -->
    <template #body>
      <AppSizeTable />
    </template>
  </UModal>
</template>

<script setup lang="ts">
import type { StoreProduct } from '@medusajs/types'

const { product } = defineProps<{
  product: StoreProduct
}>()

const { t } = useI18n()

// The price note and the shipping time are Payload copy (ProductPageInfo,
// #127). No static fallback: without the global, or with the optional field
// left empty, the line is left out. It renders the same for every visitor, so
// the page stays cacheable.
const { data: pageInfo } = useFetchProductPageInfo()

const { selectedOptions, selectedVariant, availability, setOptionValue } =
  useVariantSelection(() => product)

// The design asks for the color before the size; Medusa lists options in the
// order they were created. The sort is stable, so the rest keeps its order.
const orderedOptions = computed(() =>
  [...(product.options ?? [])].sort(
    (a, b) => Number(isColorOption(b)) - Number(isColorOption(a)),
  ),
)

const hasMoreThanOneVariant = computed(
  () => (product.variants?.length ?? 0) > 1,
)

const hasSizeOption = computed(
  () => hasMoreThanOneVariant.value && orderedOptions.value.some(isSizeOption),
)

const variantForPrice = computed(
  () => selectedVariant.value || getCheapestVariant(product),
)
const currentPrice = computed(
  () => variantForPrice.value?.calculated_price?.calculated_amount ?? null,
)
const originalPrice = computed(
  () => variantForPrice.value?.calculated_price?.original_amount ?? null,
)
const currencyCode = computed(
  () => variantForPrice.value?.calculated_price?.currency_code ?? null,
)

function unavailableValues(option: NonNullable<StoreProduct['options']>[0]) {
  return (option.values ?? [])
    .map((v) => v.value)
    .filter(
      (value) =>
        !isOptionValueAvailable(
          product,
          selectedOptions.value,
          option.id,
          value,
        ),
    )
}

const buttonLabel = computed(() => {
  if (availability.value === 'unselected') {
    return t('product.variantSelector.selectVariant')
  }
  return availability.value === 'outOfStock'
    ? t('product.variantSelector.outOfStock')
    : t('product.variantSelector.addToCart')
})

const { isCartDropdownOpen } = useCartDropdown()
const { loading, mutate } = useAddToCart()

async function handleAddToCart() {
  if (!selectedVariant.value) return
  await mutate({ variant_id: selectedVariant.value.id, quantity: 1 })
  isCartDropdownOpen.value = true
}

// The heart saves the product in this browser's wishlist (useWishlist).
// TODO(#79): a signed-in customer's list should follow them across devices
// (damiankrupa1/medusaDemo#26).
const wishlist = useWishlist()
const isSaved = computed(() => wishlist.has(product.id))
</script>

<template>
  <div class="flex flex-col">
    <!--
      TODO(#58): mock. Medusa has no brand field (damiankrupa1/medusaDemo#25),
      so every product shows the same brand. The design has no link to the
      collection here; the old one was dropped, as the owner confirmed (#59).
    -->
    <p
      class="text-[11px] font-medium uppercase leading-[1.5] tracking-[1.3px] text-color-accent"
    >
      {{ $t('product.brand') }}
    </p>
    <!-- The design's title is 44px, this size renders 48px; kept (#59). -->
    <AppHeading as="h1" variant="display" class="mt-3">
      {{ product.title }}
    </AppHeading>
    <p
      v-if="product.material"
      class="mt-[18px] text-[13px] leading-[1.5] text-color-muted"
    >
      {{ product.material }}
    </p>

    <div class="mt-4 text-[22px] font-medium leading-[1.5] text-color-ink">
      <ProductPrice
        :original-price="originalPrice"
        :current-price="currentPrice"
        :currency-code="currencyCode"
        :is-cheapest="!selectedVariant"
        display-inline
      />
    </div>
    <p
      v-if="pageInfo?.priceNote"
      class="mt-0.5 text-[10px] leading-[1.5] text-color-muted"
    >
      {{ pageInfo.priceNote }}
    </p>

    <p
      v-if="product.description"
      class="mt-6 max-w-[460px] text-sm leading-[1.65] text-color-muted"
    >
      {{ product.description }}
    </p>

    <div v-if="hasMoreThanOneVariant" class="mt-12 flex flex-col gap-6">
      <ProductOptionSelector
        v-for="option in orderedOptions"
        :key="option.id"
        :option="option"
        :current="selectedOptions?.[option.id]"
        :unavailable="unavailableValues(option)"
        @select:option="setOptionValue"
      >
        <template v-if="isSizeOption(option)" #action>
          <ProductSizeGuide />
        </template>
      </ProductOptionSelector>
    </div>
    <!--
      TODO(#58): mock. The same sentence for every product; it should be a
      per-product fit note from the backend (damiankrupa1/medusaDemo#25).
    -->
    <p
      v-if="hasSizeOption"
      class="mt-3.5 text-[11px] leading-[1.5] text-color-muted"
    >
      {{ $t('product.fitHint') }}
    </p>

    <div class="mt-6 flex gap-3">
      <!-- The design's button is 54px high with 13px text; kept 48px/12px (#59). -->
      <AppButtonPrimary
        class="flex-1"
        block
        :loading="loading"
        :disabled="availability !== 'inStock'"
        @click="handleAddToCart"
      >
        {{ buttonLabel }}
      </AppButtonPrimary>
      <button
        type="button"
        class="flex size-12 shrink-0 cursor-pointer items-center justify-center border border-color-line text-color-ink outline-offset-2 hover:border-color-ink focus-visible:outline-2 focus-visible:outline-(--color-ink)"
        :aria-pressed="isSaved"
        :aria-label="
          isSaved ? $t('product.wishlist.remove') : $t('product.wishlist.add')
        "
        @click="wishlist.toggle(product.id)"
      >
        <WishlistHeartIcon :filled="isSaved" class="size-5" />
      </button>
    </div>

    <!--
      Always mounted, so a change of the selected variant is announced. The
      in-stock text is the Global's shipping time: a static promise for every
      product, so a per-product lead time from the backend would replace it
      (damiankrupa1/medusaDemo#25).
    -->
    <p
      role="status"
      class="mt-5 text-[11px] leading-[1.5]"
      :class="
        availability === 'inStock' ? 'text-color-accent' : 'text-color-muted'
      "
    >
      <template v-if="availability === 'inStock'">
        {{ pageInfo?.shippingTime }}
      </template>
      <template v-else-if="availability === 'outOfStock'">
        {{ $t('product.availability.outOfStock') }}
      </template>
    </p>

    <ProductDeliveryInfo class="mt-4" />
  </div>
</template>

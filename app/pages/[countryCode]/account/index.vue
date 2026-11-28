<script setup lang="ts">
import type { FormSubmitEvent } from '#ui/types'
import { useFetchCustomer, useUpdateCustomer } from '~/composables/customer'
import { buildUpdateCustomerSchema } from '~/types/customer'

// "My details" (#124): the customer's name and phone, editable, and the
// e-mail they sign in with, read-only (changing it is a flow of its own).
// The account's frame (account.vue) has already shown the sign-in form to a
// visitor without a session, so there is a customer here.
const { t } = useI18n()
const { data: customerData } = useFetchCustomer()
const customer = computed(() => customerData.value?.customer ?? null)
const {
  mutate: update,
  loading: isSaving,
  error: apiError,
} = useUpdateCustomer()

const formSchema = computed(() => buildUpdateCustomerSchema(t))

const form = ref({ first_name: '', last_name: '', phone: '' })

// The form starts from the customer. The account's frame has loaded them
// already, but a lazy fetch can still be in flight (a reload, a test), so the
// form is filled when the customer arrives, and again only for another
// customer: the refresh after saving must not overwrite what is being typed.
watch(
  () => customer.value?.id,
  () => {
    form.value = {
      first_name: customer.value?.first_name ?? '',
      last_name: customer.value?.last_name ?? '',
      phone: customer.value?.phone ?? '',
    }
  },
  { immediate: true },
)

const wasSaved = ref(false)
const formError = ref<string | null>(null)

// Typing after a save takes the "saved" message away: it would no longer be true
watch(form, () => (wasSaved.value = false), { deep: true })

const onSubmit = async (
  _event: FormSubmitEvent<{
    first_name?: string
    last_name?: string
    phone?: string
  }>,
) => {
  formError.value = null
  wasSaved.value = false

  try {
    await update({
      first_name: form.value.first_name.trim(),
      last_name: form.value.last_name.trim(),
      phone: form.value.phone.trim(),
    })
    wasSaved.value = true
  } catch {
    // useUpdateCustomer() keeps Medusa's own message in `error`; this is for
    // a failure that gave none
    if (!apiError.value) formError.value = t('pages.account.details.error')
  }
}

const displayError = computed(() => formError.value || apiError.value)
</script>

<template>
  <section aria-labelledby="account-details-heading">
    <div class="flex flex-col gap-2 border-b border-color-line pb-6">
      <h2 id="account-details-heading" class="text-base text-color-ink">
        {{ $t('pages.account.details.title') }}
      </h2>
      <p class="text-[13px] leading-[1.7] text-color-muted">
        {{ $t('pages.account.details.lead') }}
      </p>
    </div>

    <UForm
      v-if="customer"
      :schema="formSchema"
      :state="form"
      class="flex max-w-md flex-col gap-2 pt-8"
      @submit="onSubmit"
    >
      <AppStatusMessage type="error" :message="displayError" class="mb-2" />
      <AppStatusMessage
        type="success"
        :message="wasSaved ? $t('pages.account.details.saved') : null"
        class="mb-2"
      />

      <UFormField
        name="first_name"
        required
        size="xl"
        class="w-full"
        :ui="{ error: 'text-xs' }"
      >
        <AppInput
          v-model="form.first_name"
          name="first_name"
          autocomplete="given-name"
          required
          :label="$t('auth.fields.firstName')"
          size="xl"
        />
      </UFormField>

      <UFormField
        name="last_name"
        required
        size="xl"
        class="w-full"
        :ui="{ error: 'text-xs' }"
      >
        <AppInput
          v-model="form.last_name"
          name="last_name"
          autocomplete="family-name"
          required
          :label="$t('auth.fields.lastName')"
          size="xl"
        />
      </UFormField>

      <UFormField
        name="phone"
        size="xl"
        class="w-full"
        :ui="{ error: 'text-xs' }"
      >
        <AppInput
          v-model="form.phone"
          name="phone"
          type="tel"
          autocomplete="tel"
          :label="$t('auth.fields.phone')"
          size="xl"
        />
      </UFormField>

      <UFormField
        name="email"
        size="xl"
        class="w-full"
        :help="$t('pages.account.details.emailHint')"
        :ui="{ help: 'text-xs' }"
      >
        <AppInput
          :model-value="customer.email"
          name="email"
          type="email"
          autocomplete="email"
          readonly
          disabled
          :label="$t('auth.fields.email')"
          size="xl"
        />
      </UFormField>

      <AppButtonPrimary
        type="submit"
        :loading="isSaving"
        class="mt-6 self-start"
      >
        {{ $t('pages.account.details.save') }}
      </AppButtonPrimary>
    </UForm>
  </section>
</template>

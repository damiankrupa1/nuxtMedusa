---
name: nuxt-vue-architecture
description: Apply consistent Nuxt 4, Vue 3, and TypeScript architecture in this storefront. Use when creating or modifying pages, components, composables, services, state, routing, or API integration.
---

# Nuxt + Vue Architecture

## First inspect the project

- Read the root `CLAUDE.md`, relevant package manifests, Nuxt configuration, and nearby implementations.
- Match the actual repository layout and conventions; do not assume a particular monorepo folder structure.
- Prefer existing utilities and module conventions over introducing a competing pattern.

## Nuxt and Vue

- Use Vue 3 Composition API and `<script setup lang="ts">` where consistent with nearby code.
- Use Nuxt conventions for pages, layouts, middleware, plugins, runtime config, and auto-imports.
- Keep server-only secrets and privileged credentials out of client bundles. Only intentionally public values belong in public runtime config.
- Respect SSR: avoid unguarded browser globals (`window`, `document`, `localStorage`) during server rendering. Use lifecycle hooks or client-only boundaries when needed.
- Avoid hydration mismatches and nondeterministic render output.
- Use `useAsyncData`/`useFetch` or the project's existing data-fetching layer consistently; avoid duplicate requests and unnecessary client-side refetches.
- Give components typed props and emits. Avoid `any`; use `unknown` and narrow it when the type is genuinely uncertain.

## `null` vs `undefined`

- Default to `null` for "intentionally no value" domain state: a lookup that found nothing, a cleared/reset field, an error slot that isn't currently set (`ref<string | null>(null)`, `computed(() => data.value?.customer ?? null)`). This already matches the codebase's own convention for by-handle repository lookups (see `data-access-layers`) and most composable error state (e.g. `app/composables/customer.ts`) — `null` reads as "no value, on purpose."
- Reserve `undefined` for what is inherently `undefined` in JS/Vue/TS rather than something you're choosing: an optional prop that wasn't passed (`defineProps<{ x?: string }>()`), an omitted optional function argument, or a destructured field that may not exist on an object. Don't fight the language by forcing those to `null` — an optional prop's "not passed" state is natively `undefined`.
- Don't mix both for the same kind of "no value" within one composable/component. `app/composables/payment.ts` currently does both (`error`/`cardContainer` default to `null`; `cardElement`, `paidPaymentIntentId`, and `stripeMethod` use `undefined`) for state that is conceptually the same "nothing yet" — when touching a file like this, align it on `null` rather than copying whichever one happens to be nearby.

## Native element vs Nuxt UI component vs small wrapper

- Reach for the Nuxt UI component (`UButton`, `UInput`, `UForm`, ...) when the control participates in form validation, loading/disabled state, or needs consistent focus-visible styling — that wiring runs through `useFormField()`/form injection and is easy to get right once centrally, easy to silently regress by hand in every form.
- A bare native element (`<button>`, `<input>`, `<form>`) is fine for a one-off control that is fully custom per design and has no validation/loading/error state to participate in (a tab switcher, a mobile-menu toggle, a cosmetic search-bar row). Forcing the Nuxt UI component there mostly means fighting its own opinionated base classes (padding, rounded, ring) for no behavioral gain.
- `UForm`'s own theme base is empty (`{ base: "" }`) — it never conflicts with custom styling, so use it (with a `zod` schema) whenever a form has real validation rules, even if its fields stay visually bespoke.
- `UFormField` only earns its keep when a child actually calls `useFormField()` (a Nuxt UI input component), which is what wires `aria-describedby`/`aria-invalid`/error-color/auto-disable-while-submitting. Wrapping a raw native `<input>`/`<label>` in `UFormField` for its scoped `error` alone adds a layer with no consumer — read the `errors` off `UForm`'s own default slot instead for that case (see the Volar gotcha below for how to bind it without a type error).
- Checkboxes are `UCheckbox` — never `UInput type="checkbox"` (`UInput`'s theme is for text fields) and not a native `<input type="checkbox">` inside a `UForm`. Use `UCheckbox` for every checkbox in a form, validated or not, so they look and behave the same; a native checkbox also ignores Tailwind border/color classes because its `appearance` is not reset. Put a link inside the label through the `#label` slot.
- An app-wide default for a Nuxt UI component (e.g. every checkbox is `neutral`, because `primary` is blue and nothing in the design is) goes in `app/app.config.ts` under `ui.<component>.defaultVariants`, not as a repeated prop on each usage and not as a wrapper component. The same goes for an app-wide look: override the theme's `slots` and `compoundVariants` there (see `ui.checkbox`). Nuxt UI builds its classes with `tailwind-variants` + `tailwind-merge`, so a class set in `app.config` replaces the conflicting theme class (`rounded-none` beats `rounded-(--ui-radius)`, a later `ring-(…)` color beats the theme's); a theme-level change can be checked in Node with `createTV()` from `tailwind-variants` against `.nuxt/ui/<component>.ts`.
- When a visual pattern (icon-only toggle, primary CTA, link-with-icon, etc.) repeats 3+ times, extract a small `app/components/app/*.vue` wrapper around the Nuxt UI component (see `button-primary.vue`, `link-button.vue`, `icon-button.vue`, `status-message.vue`) rather than re-styling the Nuxt UI component inline every time, or building one catch-all "does everything" wrapper.
- A wrapper's look (size, weight, color, tone) is chosen through its props, never overridden through `class`. A plain `app/` component appends the caller's `class` to its own, so `<AppHeading class="text-lg font-medium">` (once in `app/components/store/catalog.vue`, now `size="sm"`) put `text-lg` and `text-3xl` on the same element and CSS order — not intent — decided which won. `class` on a wrapper is for layout only (margin, flex, width). For the heading variants see "Recurring blocks in the redesign" in `frontend-ui-implementation`.
- Extract a repeated literal prop type (e.g. a shared size union) into `app/types/*.ts` once it is duplicated across 3+ components, following the existing `~/types/<domain>` import convention (see `app/types/ui.ts`).

## Where a component lives

- A section used by exactly one page lives in that page's domain folder (e.g. `app/components/home/*.vue` → `HomeCampaign`, `HomeJournal`, each rendered once from `index.vue`).
- A section used — or designed — on more than one page lives in `app/components/app/` (e.g. `AppBenefitsBar`, `AppNewsletter`). Check the design's other screens, not just today's usages in code, before deciding something is page-specific. When a page-domain component gains a second page, move it (`git mv`) rather than importing `Home*` from another page.
- i18n keys follow the component's placement: `app.<component>.*` for shared components, `pages.<page>.*` for page sections. Moving a component to `app/` means moving its keys too (`pages.home.newsletter.*` → `app.newsletter.*`), in every locale file.
- Sections shared by several pages that sit outside the page content — the benefits bar + newsletter above the footer — are rendered by `app/layouts/default.vue` and switched on per page with `definePageMeta({ prefooter: true })` (home, search, store, category, collection). Don't repeat them in each page, and don't put them inside a content component like `StoreCatalog`, which can render conditionally (`search.vue` shows it only when there is a query).
  - Read the flag through Nuxt's `useRoute()` in the layout. There it returns `nuxtApp._route`, which updates on `page:finish` — after the new page has loaded — so the block doesn't appear or vanish under the old page during navigation. Don't use vue-router's own route there.
  - Rendered in the layout, the section is one instance for as long as consecutive pages keep the flag: a typed email or the "thanks" message survives home → store → category, and is lost when passing through a page without the flag or on reload.
- Prefer a page-meta flag in the existing layout over a new layout when only a section differs. Switching layouts remounts the whole layout, `AppHeader` included, on every navigation between them. A new layout is for a different page frame, like `checkout.vue` (checkout header, minimal footer).
- Don't enable `keepalive` to preserve a shared section's state. It caches whole pages per route key, client-side only, so it never shares one instance between pages; it also keeps entire catalog trees in memory and shows stale data unless the page refetches in `onActivated`.

## Region/country routing

Every page lives under `app/pages/[countryCode]/...`; `app/pages/index.vue` is just a redirect target.

`app/middleware/region.global.ts` runs on every navigation (on the server, and in the browser during hydration and client-side navigation) and:

- Takes the country from the `countryCode` route param when it's a known region. The URL alone decides, never the cookie, so a server-rendered page is the same for every visitor.
- Otherwise redirects (`navigateTo`, default 302) with `getCountryRedirectPath()` (`app/utils/country.ts`) to the `country_code` cookie's country if it's still a region, else `useAppConfig().defaultCountry`. The cookie only picks the target; it never decides what a URL renders.
- A path without a country gets the prefix (`/store?page=2` -> `/pl/store?page=2`).
- A first segment of exactly two ASCII letters, in any case, that is not a known region is taken for a mistyped country and is replaced, not kept as part of the path (`/xx/store?x=1#h` -> `/pl/store?x=1#h`, `/xx` -> `/pl`).
- A segment that is `PL` for the `pl` region keeps that country (`/PL/store` -> `/pl/store`), whatever the cookie says.
- Anything else is a path without a country and is prefixed, so `/xxx/store` and `/pl-PL/store` still give `/pl/xxx/store`, `/pl/pl-PL/store` (a 404). That rule is why no top-level page may have a two-letter name: `/ab` would be read as a country.
- The redirect target always starts with a region's exact `iso_2`, which the middleware accepts as is, so it can't loop. With no regions loaded there is no redirect.
- It calls `useCountry().setCountry(...)` to sync `useState('country')` and the i18n locale. The `country_code` cookie is only written in the browser, so SSR responses never carry `Set-Cookie`.
- `useCountry()`/`useCountries()` (`app/composables/country.ts`) are the source of truth for the current region. Most data-fetching composables key off `country.value.region_id`.

## Internal links

- Link inside the store through `AppLink`/`AppLinkButton`/`AppButtonPrimary`, which add the country prefix. Never build `` `/${country.iso_2}/...` `` by hand: use `useCountryLink()` for a `UButton :to` and `toCountryLink(to, countryCode)` for `navigateTo`.
- A route with params (`products/[handle]`, `categories/[handle]`, `collections/[handle]`, `order/[orderId]/confirmed`) is linked as a named route without `countryCode` — `{ name: 'countryCode-categories-handle', params: { handle } }` — so `experimental.typedPages` checks the name and params: a misspelled name or a missing param is a type error. A static page (`/store`, `/cart`, `/account`) and every CMS-provided URL stay path strings.
- A computed link that is either form is typed `AppLinkTarget`; a prop that only takes a named route is `AppRoute` (both in `~/types/link`). Nuxt uses Vue Router 5.4 while `@nuxt/ui` 3.0.0 brings Vue Router 4.5 to the root, so do not pass root `RouteLocationRaw` across this boundary; `AppRoute` also deliberately omits `countryCode`.
- Guard an optional param (`product.collection?.handle ? { ... } : undefined`): a named route with an empty param resolves to no link instead of throwing.
- Payload hands out arbitrary URLs, and CMS-provided URLs are always `to: string`.
- A page reads its params with the route name, `useRoute('countryCode-products-handle').params.handle`, not `route.params.handle as string`.

## Page meta

- Per-page configuration read by the layout, a plugin or middleware is declared in `definePageMeta` (route meta), never set in a store from the page's `setup`. A page's setup runs before the new page has loaded, so a store flag would switch the layout under the old page, and every page would have to reset it on leave. Current keys — keep this list up to date when adding one:
  - `cdnCache` — share the server render through the CDN cache (read by `app/plugins/cdn-cache.server.ts`, see `frontend-performance-seo`, "Rendering and CDN cache"; also by `useFetchCustomer()`, which then fetches in the browser only).
  - `prefooter` — show `AppBenefitsBar` + `AppNewsletter` above the footer (read by `app/layouts/default.vue`).
- Read custom flags by truthiness (`v-if="route.meta.prefooter"`). Nuxt 4.6 generates `PageMeta` augmentations for its modules, so do not carry forward the Nuxt 3.16 workaround that targeted a pnpm-hashed declaration path. This project has no standalone typecheck command; verify any custom `PageMeta` augmentation with an actual typecheck before relying on it, and keep the flags readable even if added because indexed metadata cannot catch misspelled custom keys.

## Imports

- Import project files through a root alias, never a relative path (`./`, `../`) — including a sibling in the same folder (`./api.repository` → `~/repository/api.repository`). An aliased path reads the same from every file, survives moving the importing file, and can be grepped.
  - `~/` → `app/` (Nuxt `srcDir`): everything under `app/`, imported from `app/` or from `tests/`; Vitest maps `~/` to `app/`.
  - `~~/` → project root: code outside `app/`, e.g. `~~/server/types/medusa-error` inside `server/`. Nuxt generates `~~/*` in `.nuxt/tsconfig.server.json`, so Nitro resolves it.
  - Server code that Nitro doesn't auto-import (`server/utils` is, `server/repository` is not) is imported explicitly: `import { payloadRepository } from '~~/server/repository/payload.repository'`.
  - Module/virtual aliases (`#ui/types`, `#app`) stay as they are. Use `~/`, not `@/` — the repo uses `~/` only.
- Tests follow the same rule: `import Heading from '~/components/app/heading.vue'`, not `'../../../app/components/app/heading.vue'`. Vitest maps `~~/` to the project root (`vitest.config.ts`), so a test imports server code as `~~/server/...`. ESLint (`no-restricted-imports` in `eslint.config.mjs`, for `app/`, `server/` and `tests/`) rejects relative imports, but not dynamic `import()` — write those with an alias by hand.

## Where types live

- Every named `type`/`interface` lives in `app/types/<domain>.ts` and is imported with `import type { ... } from '~/types/<domain>'` — including types used by only one component. One simple rule beats a per-case judgment call. The only thing that stays inline is a component's own props/emits literal inside `defineProps<{ ... }>()` / `defineEmits<{ ... }>()`.
- A fixed set of string values (a status, a mode, a kind) is declared once as an `as const` object next to its type, never as bare literals repeated across files, and never as a TypeScript `enum` (the repo has none: a TypeScript enum emits runtime code and is a type of its own, while a union of literals is what zod's `z.enum()` infers and what stays assignable from plain strings, such as values read from JSON or storage). Pattern: `export const PREVIEW_STATUS = { off: 'off', active: 'active', expired: 'expired' } as const` and `export type PreviewStatus = (typeof PREVIEW_STATUS)[keyof typeof PREVIEW_STATUS]` in `app/types/preview.ts`; code compares and assigns `PREVIEW_STATUS.active`, so a rename or a search finds every use. When the values carry different data, keep a discriminated union and use the constants inside it (`PreviewState`: `{ status: typeof PREVIEW_STATUS.active; token: string; expiresAt: string }`), so checking `status` narrows to the fields that exist. A set that is only ever a union of plain strings with no named use sites (`StatusType` in `app/types/ui.ts`, a size prop) can stay a plain literal union; reach for the constant object once the values are compared or assigned in several files. An `as const` array that also feeds a zod schema (`SUPPORTED_LOCALES`, `CMS_GLOBAL_SLUGS`) is the same idea.
- A form type derived from a `zod` schema (`z.infer`) cannot move on its own, and hand-writing it next to the schema duplicates the shape. Move the schema with it: export a schema factory that takes `t` and the inferred type from the same file, as `app/types/filter.ts` already does for `SORT_OPTIONS` + `SortOptionsType`. Reference implementation: `app/types/newsletter.ts` (`buildNewsletterSchema`, `NewsletterForm`, `createNewsletterForm`) with its test in `tests/unit/types/newsletter.test.ts`. The component keeps only `const schema = computed(() => buildNewsletterSchema(t))`. A schema outside the component can be unit-tested in Vitest directly, without mounting the component, stubbing Nuxt UI or mocking `$t`.
- When a server handler receives what the form submits, the form's schema is also the request schema — one definition per form. Make the factory's `t` optional (`t?.('validation.emailInvalid')`; without it zod keeps its own English messages) and export the server's instance next to it: `signinRequestSchema = buildSigninSchema()` in `app/types/customer.ts`, used by `server/api/customers/login.post.ts` through `parseRequestInput()` (see `data-access-layers`, "Request input is parsed with zod"). A request with no form (a query, route params, or profile update) still gets its schema in `app/types/<domain>.ts`, derived from the form's schema where one exists (`updateCustomerRequestSchema` in `app/types/customer.ts` uses `.pick()`/`.partial()`) instead of restating its rules.

## Form state

- The `zod` schema is the single source of truth for a form's shape; its type comes from `z.infer`. Don't hand-write an interface that the schema then has to match (`satisfies z.ZodType<T>` only catches some drift), and don't model form state as a class — the codebase has no classes in `app/` or `server/`, and `UForm` hands `onSubmit` a plain object parsed by `zod` anyway, never a class instance.
- Every field the form collects belongs in the schema and in `state`, even one without validation rules (the newsletter's `interests`). A field kept in a separate `ref` is missing from `event.data` in `onSubmit` and gets silently dropped once a backend is wired.
- Initial state comes from a factory that returns a new object on every call — `reactive(createNewsletterForm())`. Never call `reactive()` on a shared module-level object: `reactive` wraps that same object instead of copying it, and returns the same proxy for it every time, so values typed into one form instance show up in every other instance and on the next page.

## Colors as tokens, not raw hex

- Never hardcode a raw hex value in a Tailwind arbitrary-value class (`bg-[#dcd4c7]`, `text-[#dbddd3]`). Add it as a CSS variable in `app/assets/css/variables.css`, map it under `@theme` and expose a `@utility` for it in `app/assets/css/main.css`, following the existing `--color-ink`/`--color-paper`/`--color-sand`/`--color-stone`/`--color-sage` pattern, then use the resulting `bg-color-*`/`text-color-*` utility.
- A `*-color-*` class only exists if `main.css` has its `@utility`; the `@theme` entry generates `bg-ink`/`border-ink`, not `bg-color-ink`. A missing one generates no CSS and no error: `bg-color-accent` (shop-the-look's panel) and `border-color-ink` (the underlined links) were used for a while without one. Add the `@utility` together with the first usage.
- This applies even to a color used only once today — a raw hex with no name is already a latent duplicate waiting to be pasted into the next component, and a design change then means grepping for hex strings across the codebase instead of editing one variable. Check for an existing close token first (e.g. `--color-sand` vs `--color-stone` are both muted beiges but are genuinely different shades — don't collapse distinct design colors into one token just to avoid adding a new one).

## Focus-visible styling

- Never pair `focus:outline-none` on a custom-styled element without an explicit `focus-visible:*` replacement (ring/outline) — this silently breaks keyboard-focus visibility (WCAG 2.4.7) while looking fine to a mouse user, so it is easy to ship unnoticed.
- The keyboard focus style is one utility, `focus-ring` (`@utility` in `app/assets/css/main.css`): a 2px `--color-ink` outline, 2px outside the element, on `:focus-visible`; `focus-ring-paper` is the same in `--color-paper` for ink backgrounds (the preview banner). Add it to a custom-styled link, button or summary instead of spelling out `focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--color-ink)`, and add a variant there (not a copy in a template) when a surface needs another color. `tests/unit/styles/focus-ring.test.ts` fails on any `focus-visible:outline-*` in `app/**/*.vue`; the one allowed exception is `AppButtonPrimary`, which only replaces the color of the outline Nuxt UI's `UButton` theme already sets (tailwind-merge drops the theme's `focus-visible:outline-inverted` only for another `focus-visible:outline-*` color class, and a custom utility isn't one). The utility sets `outline-solid` and doubles `:focus-visible` (`&:focus-visible:focus-visible`) on purpose: Nuxt UI's `UInput` and neutral `link` `UButton` carry `focus:outline-none`, which sets `--tw-outline-style: none` with the same specificity as a single `:focus-visible`, and in the built CSS it comes after `focus-ring`, so the ring was invisible on the newsletter and search inputs (seen in Chromium, #136 follow-up). Keep both, or the outline disappears again; `tests/unit/styles/focus-ring.test.ts` pins them and `tests/e2e/specs/accessibility/focus.spec.ts` reads the computed outline of those two inputs.
- Nuxt UI's own theme does not apply this consistently either: `UButton`'s variants all get a `focus-visible:ring-*` compound class, but `UInput`'s `ghost`/`soft`/`none` variants currently do not. Check the actual rendered focus state for the specific variant/color you pick — don't assume a Nuxt UI component is accessible by default just because it's a shared component.

## Text recipes as utilities

- A text style that repeats across templates is an `@utility` in `app/assets/css/main.css`, like `focus-ring`, not a class list copied into each file (the copies drift, e.g. `leading-[1.5]` vs `leading-normal`). Current ones, each built with `@apply` from the same classes the templates used:
  - `copy-lead` — 13px / 1.7 muted paragraph under a heading or in an empty state.
  - `copy-note` — 11px / 1.5 muted note (delivery, gallery, size guide).
  - `link-underline` — ink link underlined until hovered (`hover:`); `link-underline-muted` — muted link that turns ink on hover. A link inside a `group` that underlines on `group-hover:` keeps its own classes.
- Layout, spacing and one-off size stay in the template (`max-w-[420px] copy-lead`, `text-xs link-underline`). Don't make a utility out of a plain flex row (`flex items-center justify-between`): it is already one Tailwind class group and a name says nothing more.

## Known TypeScript/Volar gotchas with `zod` + `UForm`

- This project is on `zod@^4`. Its string-format shorthand methods (`z.string().email()`, `.url()`, `.uuid()`, `.jwt()`, `.emoji()`, `.guid()`, ...) are deprecated in favor of top-level schema functions: use `z.email(message)`, `z.url(message)`, `z.uuid(message)`, etc. instead of chaining them off `z.string()`. The old chained form still compiles but is flagged deprecated by the type checker/IDE.
- `UForm`'s default slot is typed `default(props?: { errors: FormError[] })` — the optional `props?` means Volar/vue-tsc treats the slot-scope value as possibly `undefined`, so destructuring it directly in the template (`v-slot="{ errors }"`) throws `Property 'errors' does not exist on type '{ errors: FormError[] } | undefined'`. Bind the whole slot-scope object instead and read through it with optional chaining:
  ```vue
  <UForm v-slot="formSlot" :schema="schema" :state="state" @submit="onSubmit">
    ...
    <AppStatusMessage type="error" :message="formSlot?.errors?.[0]?.message ?? null" />
  </UForm>
  ```

## Responsibility boundaries

- Components should primarily render UI and coordinate user interactions.
- Put reusable stateful view logic in composables.
- Put business rules in focused services/domain functions when they are reused or non-trivial.
- Pinia is not installed. Shared client state lives in a composable on Nuxt's `useState` (e.g. `isCartDropdownOpen` in `app/composables/cart.ts`), plus a cookie when it must survive a reload, read client-side only on CDN-cached pages; server data goes through `useLazyAsyncData`. Don't add Pinia for a per-page flag or a single shared value — propose it only for several related stores with actions and getters, and discuss the new dependency first.
- Introduce interfaces/adapters/repositories only when they isolate a real boundary (for example, an external API) or improve testability. Do not add layers mechanically.
- Medusa and Payload are such real boundaries. On the server their calls live in `server/repository/*.repository.ts`, and handlers only do HTTP (see `data-access-layers`, "Server layers").
- Use dependency injection when it improves replaceability or testing; do not replace simple construction with an elaborate DI system without a reason.
- Keep API DTOs separate from view models when transformations or domain semantics justify it.

## Errors and async state

- Handle loading, empty, success, and failure states where relevant.
- Do not swallow errors silently. Preserve useful context and use the project's established error handling.
- Avoid fire-and-forget promises unless intentional and safely handled.

## Maintainability

- Prefer explicit, readable code over clever abstractions.
- Keep functions cohesive and avoid unrelated edits.
- Follow the existing ESLint, Prettier, naming, import, and file organization rules.
- Add comments for non-obvious decisions, not for code that is self-explanatory.

## Directory layout

- `app/pages`: file-based routes, all nested under `[countryCode]`.
  - The account (#123, #124) is a frame with nested sections. `account.vue` shows the sign-in/register form for a visitor without a session, else the heading, the sections' navigation and `<NuxtPage />`; it is `noindex` for every section.
  - `account/index.vue` is "My details": name and phone editable through `useUpdateCustomer()` and `buildUpdateCustomerSchema(t)`, the same schema `me.post.ts` parses. The e-mail is read-only, being the sign-in identity.
  - `account/orders/index.vue` is the list (`?page=`, `UPagination` above one page); `account/orders/[orderId].vue` is an order, with `OrderDetails` (`app/components/order/details.vue`, shared with the confirmation page).
  - The route names are `countryCode-account`, `countryCode-account-orders`, `countryCode-account-orders-orderId`.
  - robots.txt's `account` rule is a prefix, so the sections are disallowed as well.
  - Dates print in `SHOP_TIME_ZONE` (`app/utils/order.ts`) so the server render and the browser agree.
- `app/components`: organized by domain (`cart`, `checkout`, `product`, `order`, `collection`, `store`, `auth`, `app`, `wishlist`, `info` (the information pages' layout)), with further subfolders for compound UI (e.g. `checkout/address`, `checkout/payment`, `cart/item`).
- `app/composables`: one file per domain (`cart`, `category`, `checkout`, `cms`, `collection`, `country`, `customer`, `filters`, `medusa` (`useMedusaClient()`), `order`, `payment`, `preview`, `product`, `wishlist`), plus `not-found` (shared by the by-handle pages), `seo` (canonical/hreflang, product JSON-LD) and `info-page` (`useInfoPage()`: an information page's Payload copy, 404 and head). They call into `app/services` and/or `app/repository` rather than Medusa directly (see `data-access-layers`).
- `app/services`: `*.service.ts` business-logic layer between composables and repositories (cart, category, cms, collection, customer, order, payment, product). `data-access-layers` says which ones actually have callers.
- `app/repository`: `*.repository.ts` data-access layer.
  - `api.repository.ts` provides the shared `useMedusaClient()` + error-handling wrapper that the product, category, collection, country, order, payment, cart and customer repositories build on.
  - `stripe.repository.ts` is the Stripe.js counterpart.
  - `cms.repository.ts` is the Payload counterpart.
  - `preview.repository.ts` checks the preview token.
- `app/utils`: pure helpers, auto-imported by Nuxt (`price`, `product`, `address`, `country`, `link`, `medusa` (the page client's config), `medusa-response`, `payment`, `percentage-diff`, `homepage`, `seo`, `structured-data`, `info-pages`, `preview`, `async-data` (`isLoadingWithoutData()`, whether a section shows its loading placeholder), `zod`, `http-error`), plus `capture-error` and `sentry` (see `error-reporting`).
  - `zod` is the `z` every app schema imports.
  - `http-error` gives the status of whatever an HTTP call threw. `isTooManyRequestsError()` lets the sign-in and register forms explain a `429` (#91).
  - `seo.ts` and `medusa-response.ts` are also imported from `server/`, so they import their own dependencies explicitly.
- `server/repository`: `*.repository.ts`, one per external boundary (`payload.repository.ts`, `medusa.repository.ts` for regions and the sitemap, `customer.repository.ts` for Medusa's customer/auth calls). Imported explicitly with `~~/server/repository/...`.
- `server/api`: Nitro route handlers for `customers`, `regions`, `cms` and `preview`; `__sitemap__/urls` feeds `/sitemap.xml`. Catalog repositories call Medusa directly rather than through local product/category/collection handlers.
- `server/utils`: `handler.ts` / `server/types/medusa-error.ts` (error-wrapping for API routes), `validation.ts` (`parseRequestInput()`), `cms.ts` (slug/query validation for the Payload proxy; `robots.ts` and `pagination.ts` are the other pure, unit-tested helpers), `session-cookie.ts` (the `medusa_jwt` cookie), `medusa.ts` (`serverMedusaClient(event)`; its page-side counterpart is `app/plugins/medusa.ts`), `preview.ts` / `preview-token.ts`.
- `server/plugins/preview.ts`, `app/types/preview.ts`, `app/plugins/preview.client.ts`, `app/composables/preview.ts`, `app/utils/preview.ts`, `app/repository/preview.repository.ts`, `app/components/app/preview-banner.vue`: the draft preview (see `draft-preview`). Its tests share `tests/unit/server/preview-harness.ts`.
- `server/routes/robots.txt.ts`: `/robots.txt`.
- `sentry.client.config.ts`, `sentry.server.config.ts`: Sentry init for the `@sentry/nuxt` module. They must stay at the project root.

## Modules and dependencies

- Key modules in `nuxt.config.ts`: `@nuxt/ui` (with `colorMode: false`), `@nuxt/image`, `@nuxt/eslint` (stylistic rules enabled), `@nuxtjs/sitemap` (pulls in `nuxt-site-config`). Nuxt 4-compatible releases are used for Sitemap 9.1, Image 2.2, ESLint 1.17, i18n 10.6 and Sentry 11.10.
- The Medusa SDK (`@medusajs/js-sdk`, pinned to the same version as `@medusajs/types`) is used without a module since #89 (`@nuxtjs/medusa` 1.2.0 was unmaintained).
  - `app/plugins/medusa.ts` provides the page's client (`$medusa`, read through `useMedusaClient()`), `server/utils/medusa.ts` the server routes' (`serverMedusaClient(event)`), both from `runtimeConfig.public.medusa`.
  - It needs no `build.transpile` or `optimizeDeps` entry: Vite pre-bundles it, with its CommonJS `qs`, in dev, and Nitro bundles it. The former `optimizeDeps.include: ['qs']` was needed only because the module transpiled the SDK.
- `@nuxt/ui` stays at 3.0.0 so a bump doesn't expand into its major v4 component/API migration: Nuxt UI is used in 54 Vue files, and the v4 guide documents renamed/removed components and form behavior changes. Its v3 build succeeds on our Nuxt 4 (CI's `pnpm build` checks it on every bump). Migrate UI separately with visual review.
- `jose` (pinned to 6.2.13, the library Payload signs with) is used only on the server, by `verifyPreviewToken()`.
- Stripe is integrated via `@stripe/stripe-js` using `runtimeConfig.public.stripeKey`, only through `stripe.repository.ts`. The review step's payment flow (card, BLIK, Przelewy24 redirect and return) lives in `useCartPayment()` (`app/composables/payment.ts`).
- `@nuxt/icon` (installed by Nuxt UI) puts only the `lucide` and `flag` collections into the server function. Every other icon must appear as a literal name in the source so the client-bundle scan picks it up. An icon name built at runtime from another collection won't render unless that collection is added to `icon.serverBundle.collections`.
- Don't enable `i18n.bundle.dropMessageCompiler`: with it every server render fails with `unhandled node type: 0`.
- `h3` is a devDependency pinned to the exact version Nitro uses at runtime (1.15.11, same as `nitropack`/`@nuxt/nitro-server` in the lockfile). The repo uses `shamefully-hoist` and `@nuxt/test-utils` has an optional h3 2.x peer, so without the pin `node_modules/h3` could be 2.0.8 and the server tests (`createError`, `isError`) would assert against an h3 that production doesn't use. Bump it together with Nitro, to whatever version `pnpm why h3` shows for `nitropack`.

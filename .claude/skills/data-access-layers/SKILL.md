---
name: data-access-layers
description: 'How data reaches the storefront: the app-side repository -> service -> composable layers, the server-side layers (server/repository, server/services, server/api handlers, defineWrappedResponseHandler, medusaRepository, payloadRepository), zod validation of request input (parseRequestInput) and of Medusa responses (parseMedusaResponse hard/soft), data-fetching cache keys, by-handle 404s, cart cookie, and the browser-only wishlist. Use when adding or changing a repository, service, composable that fetches data, a server API route, a Medusa call, a zod schema for a request or a response, or the wishlist.'
---

# Data access layers

## App side: repository -> service -> composable

Most Medusa Store API access flows through three layers under `app/`.

1. **Repository** (`app/repository/*.repository.ts`): thin data-access functions.
   - `apiRepository()` wraps `useMedusaClient()` (`app/composables/medusa.ts`, the client `app/plugins/medusa.ts` provides) with a `request()` helper that reports (`captureError`) and rethrows errors.
   - The `product`, `category`, `collection`, `order`, `payment` and `cart` repositories all call `apiRepository()` and issue `client.store.*` calls directly.
   - `customer.repository.ts` and `country.repository.ts` call `server/api/customers/**` and `server/api/regions` via `$fetch`: auth needs the server-side cookie session, and regions are cached on the server.
     - Customers go through `apiRepository()`'s `request()`.
     - Regions report only a request without an answer, since the server reported every answer, as `fetchGlobal()` does.
   - `stripe.repository.ts` wraps Stripe.js instead of Medusa: lazy `loadStripe`, card element, card/BLIK/Przelewy24 confirmations, PaymentIntent lookup. It turns Stripe's `{ error }` results into thrown errors and reports all but the customer-side ones (`card_error`, `validation_error`).
   - `cms.repository.ts` is the Payload counterpart (see `payload-cms-integration`); it calls the `server/api/cms` proxy with `$fetch`, not `apiRepository()`, since that wrapper is Medusa-specific.
2. **Service** (`app/services/*.service.ts`): composes repository calls and adds business logic.
   - `cart.service.ts`, `customer.service.ts` and `payment.service.ts` carry real logic and are consumed by composables: the cart-id lifecycle, region reconciliation, `refreshNuxtData` side effects. For payment: picking the Stripe confirmation by provider and checking the payment Przelewy24 redirected back from.
   - `category.service.ts`, `collection.service.ts`, `order.service.ts` and `product.service.ts` are thin pass-throughs with **no callers**: their composables call the repository directly.
   - If you touch one of those domains, either wire the composable through its service (so the layer earns its keep) or remove the unused service. Don't add a fourth pattern.
3. **Composable** (`app/composables/*.ts`): the Vue-facing layer.
   - Reads use `useLazyAsyncData`/`useLazyFetch` (cache keys below).
   - Writes use a `loading`/`data`/`mutate()` shape.

When adding a new Medusa-backed feature, put the client call in a repository, any orchestration or business logic in a service, and expose it to components through a composable. Don't call `useMedusaClient()` or `$fetch` directly from a composable or component.

## Data-fetching conventions

- Reads use `useLazyFetch`/`useLazyAsyncData` with explicit, colon-delimited cache keys that encode the params they depend on, e.g. `` `products:${collection_id}:${category_id}:${limit}:${offset}:${region_id}` `` and `` `product:${handle}:region:${region_id}` ``. A new fetcher follows this so `refreshNuxtData`/payload lookups keep working.
- By-handle repository lookups (product, category, collection) return `null` when nothing matches. Their pages call `useNotFoundWhenMissing(data, status, message)` (`app/composables/not-found.ts`), so a missing handle answers a real 404 instead of an empty page, on the server and after client-side navigation.
- `useFetchProductByHandle` (`app/composables/product.ts`) has a `default()` that scans other cached `products:*` payload entries for a matching handle to avoid a network round-trip. Keep that in mind when changing product list cache keys.
- Cart/order/payment/customer mutation composables share one shape: a `loading` ref, a `data` ref and an async `mutate(...)`. They call `refreshNuxtData('cart')` / `refreshNuxtData('customer')` after any mutating call, done inside the service (e.g. `cart.service.ts`, `customer.service.ts`).
- Cart identity is a `cart_id` cookie managed by `useUserCart()` (90-day maxAge), not Medusa session state.
  - Carts are created on the first add to cart (`updateOrCreateLineItem`).
  - `useFetchCart()` only retrieves one and returns `{ cart: null }` before that: treat `null` as an empty cart and `undefined` as still loading.
- A Medusa answer the code relies on is checked where it enters, in the repository, with `parseMedusaResponse()` (below), never in a composable or component.

## Server API routes

`server/api/**` are Nitro/H3 handlers.

- `customers/**` builds its `customerRepository(serverMedusaClient(event))` from `serverMedusaClient(event)` (`server/utils/medusa.ts`) and is wrapped in `defineWrappedResponseHandler` (`server/utils/handler.ts`). The wrapper catches thrown errors, extracts `MedusaError` `status`/`message` and re-throws as an H3 error. An error that already is an H3 error, like a validation 400, passes through unchanged.
- Only `server/api/customers/**` (login/register/logout/me and the customer's `orders`, for the server-side cookie session), `server/api/regions` and `server/api/cms/[slug]` are called from `app/` today.
  - `regions` is a `defineCachedEventHandler`, since the region middleware needs regions on every server render.
  - `cms/[slug]` is the Payload proxy. It is not Medusa, so it is not wrapped in `defineWrappedResponseHandler`.
- The catalog (products, categories, collections) has no server handlers: its repositories call `client.store.*` straight from the client/SSR context.

## Server layers

The same idea applies on the server, so a handler never talks to an external system itself. Every server handler follows this since issue #43 (the Payload proxy, `regions`, `__sitemap__/urls` and `customers/**`). Don't write new handlers the old way.

- **`server/repository/*.repository.ts`**: one file per external boundary (Medusa, Payload).
  - It alone knows that system's URL or SDK calls, normalises its input (e.g. trailing slashes), sets the timeout and maps an upstream failure to an H3 error.
  - It reports an external system's failure itself, through `captureError()` like `apiRepository()` does (the Payload repository with `source: 'payload'` and the slug as `global`). It links the reported error as the `cause` of the H3 error it throws, so Sentry's Nitro hook doesn't report that H3 error again. The handler and the app side don't repeat it.
  - It takes its configuration as arguments (`payloadRepository(baseUrl)`), so a test needs no runtime config.
  - Nitro auto-imports only `server/utils`, so a handler imports a repository explicitly: `~~/server/repository/payload.repository`.
- **`customer.repository.ts`** (Medusa auth + store customer, for `customers/**`) is the exception: it neither catches nor reports Medusa errors, because its only callers are wrapped in `defineWrappedResponseHandler()`. Its contract is in `medusa-storefront`, "Customer session".
- **`medusaRepository(event)`** (`server/repository/medusa.repository.ts`) wraps `serverMedusaClient(event)` for `regions` (`listRegions()`) and the sitemap (`listSitemapCatalog()`, which walks products, categories and collections with `listAllPages`).
  - It reports a Medusa failure once (`source: 'medusa'`; a 4xx stays a breadcrumb) and throws an H3 error with Medusa's status (500 without one) and the reported error as `cause`.
  - Handlers that use it are therefore not wrapped in `defineWrappedResponseHandler`, which would report the same failure again. `customers/**` is wrapped on purpose, because `customerRepository()` does not report.
- **`server/services/*.service.ts`**: only when something composes several repository calls with logic. No pass-through services. None exists yet: login and register only hand the token from one Medusa call to the next and set or clear the cookie after the last, which is HTTP, so they stay repository calls in the handler.
- **Handlers** do HTTP only: `parseRequestInput`, cookies, status codes, cache options, then one repository or service call (login: two, register: three, with the session cookie set or cleared after the last).

## Request input is parsed with zod

- Every handler passes its body (`readBody`), query (`getQuery`) and route params (`getRouterParams`) through `parseRequestInput(schema, input, part)` (`server/utils/validation.ts`) and only uses what it returns.
- Invalid input is a `400` (`message: 'Invalid request body'`, `data: z.flattenError(...)`), never a Medusa error or a 500.
- The schemas live in `app/types/<domain>.ts` next to their inferred types, never inline in a handler. A form's schema is the request schema (`buildSigninSchema(t)` in the form, `signinRequestSchema = buildSigninSchema()` with zod's English messages on the server), so there is one definition per form.
- Query schemas are whitelists: unknown parameters are dropped and server-controlled fields cannot be overridden.
- h3's `readValidatedBody`/`getValidatedQuery` aren't used: they wrap the thrown error in a second one, which buries the issues.
- App schemas import `z` from `~/utils/zod`, never `'zod'` (see `frontend-performance-seo`, "Security headers").

## Medusa responses are validated with narrow zod schemas (#84)

The backend is deployed on its own, so a version drift or a changed field used to show up as `undefined` far from its cause. A full schema of carts/products/customers would duplicate `@medusajs/types` and fail on every harmless Medusa addition.

- A schema lists **only the fields the code reads**, as `z.looseObject`s, in `app/types/<domain>.ts`.
- Each object is written `z.looseObject({ ... } satisfies MedusaResponseShape<SdkType>)` (`app/types/medusa.ts`), so it can't name a field the SDK type lacks or widen one.
- One helper, `parseMedusaResponse(schema, data, label, policy)` (`app/utils/medusa-response.ts`), holds the policy and returns `data` itself.
  - `hard` (session, payments, order): throws `Unexpected <label> response from Medusa` (the zod error as `cause`, no received values) for the caller's error path to report.
  - `soft` (displayed or routed-on data, where the page has an error state already, e.g. regions; later the catalog): reports once and returns `{ success: false, error }` for the existing error state.
  - Pick the policy by what a wrong answer costs.
- `app/utils/medusa-response.ts` is also imported by `server/repository`, so it imports its own dependencies explicitly.
- Validated today:
  - the session and customer answers in `server/repository/customer.repository.ts` (hard: tokens, refresh, `customer.id`/email/names/phone; a mismatch is a 500 and no session cookie);
  - the regions in `medusaRepository().listRegions()` (soft: a mismatch is a 502 like a regions outage, never an empty list the cache would keep).
  - the payment answers and the cart completion, in the browser (hard; schemas in `app/types/payment.ts` and `app/types/order.ts`): `paymentRepository()`'s provider list and the payment collection a started session returns, and `cartRepository().completeOrder()`.
    - A session needs `provider_id`, `status` and `data`. For the Stripe methods the review step confirms (`getStripePaymentMethod()`) it also needs `data.client_secret` and `data.id`, else it would look like a session that needs no payment.
    - A completion is `type: 'order'` with `order.id`, or `type: 'cart'` with `error.message`/`error.type`; nothing else is taken for either.
    - A hard check in the app goes through `apiRepository().request(promise, check)`: it reports the thrown error once (`source: 'medusa'`, `type: 'invalid_response'`) and rethrows it to the existing error state (the payment step's "initFailed", the review step's error).
  - The cart itself, the order confirmation page (`orderRepository().retrieveOrder()`, display data) and the catalog are not validated yet (rest of #84).
  - Payload responses are validated too (see `payload-cms-integration`).
- A new schema gets the four tests of `tests/unit/types/country.test.ts`: the recorded sample, an added field (passes), a missing used field, a wrong type. Recorded samples are in `tests/fixtures/medusa.ts`.
- `tests/e2e/specs/contract/medusa-responses.spec.ts` (`@medusa`) checks the real Medusa against the schemas.

## Wishlist: browser only

The wishlist (saved products, `/[countryCode]/wishlist`, the hearts) is kept in the browser only. Nothing is stored on the backend yet; the plan and the open decisions are in #79 (backend: damiankrupa1/medusaDemo#26), and every stand-in in the code is marked `TODO(#79)`.

- `useWishlist()` (`app/composables/wishlist.ts`) holds product ids in `localStorage` (`wishlist`, parsed and validated by `parseWishlist()` in `app/utils/wishlist.ts`, newest first, at most `WISHLIST_MAX_ITEMS`) and shares them through `useState`.
- The server render never reads it: `entries` is empty on the server and during hydration, and `app/plugins/wishlist.client.ts` loads the stored list on `onNuxtReady` (and on the `storage` event of another tab).
- So a page that shows saved state renders the same for every visitor and stays cacheable. That covers the product page's heart and the hearts of `ProductCard` with `withSaveIcon`, whose link and button are siblings, never nested.
- The wishlist page itself is not `cdnCache`, is `noindex` and is disallowed in `robots.txt`.
- `useFetchWishlistProducts()` fetches the products by id in the browser only (`server: false`, key `wishlist:<ids>:<region>:<locale>`).
- An id it asked for and Medusa did not return is kept as an item without a product (`resolveWishlistItems()`), which the page shows as `WishlistUnavailableItem`. A failed request is the error state instead.

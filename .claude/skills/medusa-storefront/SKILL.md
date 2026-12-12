---
name: medusa-storefront
description: Implement and debug storefront functionality integrated with Medusa v2, including products, collections, regions, cart, checkout, shipping, and payments. Use for changes involving Medusa APIs or commerce flows.
---

# Medusa Storefront Integration

## Verify the installed version and existing integration

- Inspect `package.json`, the lockfile, the Medusa SDK/module configuration, runtime config, and existing API wrappers before coding.
- This project has used Medusa v2.19; confirm the installed version rather than assuming documentation or examples match.
- Prefer the existing SDK usage patterns: `useMedusaClient()` (`app/composables/medusa.ts`, provided by `app/plugins/medusa.ts`) in the app's repositories, `serverMedusaClient(event)` (`server/utils/medusa.ts`) on the server. There is no Medusa Nuxt module (removed in #89). Do not mix incompatible SDK versions or copy v1 examples into a v2 project.
- Never invent endpoint names, request shapes, response fields, or provider configuration. Check installed types and version-matched documentation/source.

## Product data

- Account for region, currency, sales channel, publication status, pagination, and product variants as required by the existing implementation.
- Handle missing images, prices, variants, and optional product fields without crashing.
- Keep API response types accurate. Transform API data into view models at a clear boundary when helpful.
- Validate a Medusa answer the code relies on in its repository with `parseMedusaResponse()` (`app/utils/medusa-response.ts`, #84): a narrow `z.looseObject` schema in `app/types/<domain>.ts` with only the fields the code reads, each object `satisfies MedusaResponseShape<SdkType>`. `hard` for session, payments and orders (throws, the caller's error path reports), `soft` for displayed or routed-on data (reports once, the caller shows its existing error state). Details in `data-access-layers`, "Medusa responses are validated with narrow zod schemas".
- Ensure localized content and slugs follow the project's i18n conventions for Polish and English.

## Cart and checkout

- Treat cart, shipping, payment, and order flows as high-risk.
- Follow the installed SDK's required sequencing and use the server as the authority for prices, inventory, shipping totals, discounts, and order state.
- Never trust client-supplied totals or treat a client-side success screen as proof of a completed payment/order.
- Prevent duplicate submissions in the UI where appropriate, but do not claim that a disabled button alone provides payment idempotency.
- Preserve cart identity and state according to the current Medusa integration; verify behavior after refresh and across navigation.
- Handle stale carts, unavailable variants, invalid addresses, failed shipping selection, and payment failures explicitly.
- Do not log access tokens, customer data, payment details, or secrets.

## Customer session

The customer session is the JWT Medusa issues at login/register, kept in the `medusa_jwt` cookie and handled only by `server/utils/session-cookie.ts` (`getSessionToken`, `setSessionCookie`, `clearSessionCookie`; issue #78). Authenticated handlers (`me.get.ts`, `me.post.ts`) pass the token to `customerRepository()`, which sends it as `Authorization: Bearer <token>`.

### Cookie attributes

- `HttpOnly`, `SameSite=Lax`, `Path=/`.
- `Max-Age` until the token's `exp` (decoded, not verified, since Medusa verifies it; 24h, Medusa's default `jwtExpiresIn`, when unreadable).
- `Secure` when the request came over https, i.e. h3's `getRequestProtocol()`, which trusts `x-forwarded-proto: https` (Vercel's edge sets it). Local `pnpm dev`/`pnpm preview` and the e2e build run on plain http and get no `Secure`. A deployment behind a TLS proxy that doesn't send `x-forwarded-proto` would lose `Secure`.
- Clearing uses the same attributes, so it replaces the cookie it deletes.

### Nothing in the browser may read it

- Never read the token with JS, store it in the browser, or authenticate the browser's `useMedusaClient()` as the customer.
- The browser's Medusa client (`auth.type: 'session'`, kept from the former `@nuxtjs/medusa` defaults by `buildBrowserMedusaConfig()` in `app/utils/medusa.ts`) never authenticates as the customer.
- Every customer call goes through `server/api/customers/**` (`app/repository/customer.repository.ts`). Add a server route for a new customer call instead of moving one to the browser client.
- Customer data that the browser needs comes from `/api/customers/me`.

### The server render sees the session too (#81)

- During SSR the global `$fetch` sends none of the visitor's cookies, so `customerRepository().fetchCustomer()` (`app/repository/customer.repository.ts`) asks `me` through `useRequestFetch()`, which forwards the page request's headers (and is `$fetch` itself in the browser).
- `useFetchCustomer()` (key `customer`) therefore fetches the customer in the server render of per-visitor pages (account, wishlist's guest banner), and a signed-in customer's reload shows the account, not the sign-in form.
- On a `cdnCache` page it passes `server: false` and fetches in the browser only, because such a page must render the same for every visitor (see `frontend-performance-seo`, "Rendering and CDN cache"). A new fetcher that forwards cookies must do the same.
- Take `useRequestFetch()` when the repository is created (in setup), not inside the async handler.
- `tests/e2e/specs/account/session.spec.ts` (`@medusa`) checks the server-rendered account page with JavaScript off.

### Login and register

- Both set the cookie only after every Medusa call succeeded.
- When a later call fails (`retrieveCustomer`; `createCustomer` or `refreshToken`), they clear the cookie, which also drops a session the browser had before. Medusa's status and message go on unchanged, reported once by the wrapper.
- A failed first call (wrong password, existing identity) and a `400` leave the cookie alone (no `Set-Cookie`).
- After a failed `createCustomer` Medusa keeps the auth identity without a customer, so registering that email again answers "Identity with email already exists".

### `GET me`, `POST me`, logout

- `GET me` answers `{ customer: null }` without a (non-empty) cookie, without asking Medusa. It also does so when Medusa refuses the token (a `401`, not reported; the cookie isn't cleared then, it expires with the token).
- `POST me` answers `401` before reading the body or touching Medusa when the cookie is missing or empty.
- Logout clears the cookie and does not call Medusa.
- Logout can't revoke the token in Medusa: the customer JWT is stateless and Medusa 2.19 has no revocation route. The SDK's `auth.logout()` only ends a Medusa cookie session via `DELETE /auth/session`, which this server never opens since #82. A token copied before logout stays valid until its `exp`, 24h at most with today's backend config. Don't claim otherwise in UI copy or docs.
- Shortening that means setting `http.jwtExpiresIn` in the Medusa backend; the cookie follows the token's `exp` by itself.

### The two Medusa clients

They have different `auth` on purpose.

- The page's keeps `type: 'session'`. It decides the CORS credentials mode; don't change it without a real Medusa to check against.
- The server's, `serverMedusaClient(event)` (`server/utils/medusa.ts`, typed, one client per request on `event.context`), has `auth: { type: 'jwt', jwtTokenStorageMethod: 'nostore' }` (#89).
- That makes the SDK's `auth.login()`/`auth.register()` in `server/repository/customer.repository.ts` safe. With the page client's `type: 'session'`, `auth.login()` follows the token with `POST /auth/session`, a Medusa cookie session (`connect.sid`, kept in the backend's session store) that the server never uses and nothing ends (#82). With `'local'` storage, `auth.register()` stores the token in `localStorage` without awaiting it, an unhandled rejection on the server.
- Never build the server client from the page client's config. `tests/unit/server/customer.repository.test.ts` and `medusa-client.test.ts` run login and register against the installed js-sdk with that config and a stubbed network (one request each, no `/auth/session`, no unhandled rejection).

### `customerRepository()`

- It takes the request's SDK client, `customerRepository(serverMedusaClient(event))`, never a client shared at module level. Every call made as the customer takes the token as an argument.
- It neither catches nor reports Medusa errors: its only callers are wrapped in `defineWrappedResponseHandler()`, which already reports a Medusa error once (`source: 'server-api'`) and keeps its status and message. Reporting in the repository would double it.
- Login and register use the SDK's `auth.login()`/`auth.register()` (`customer`/`emailpass`). A login answer that is not a token (redirect, MFA challenge, verification step) is a 500.
- The registration token has an empty `actor_id`, which Medusa refuses for `/store/customers/me`. So register exchanges it with `refreshToken()` (the SDK's `auth.refresh()`, `POST /auth/token/refresh`) once the customer exists, and that token is the session (#45: with the registration token a new customer was signed out on the next request).
- Its session and customer answers are validated with hard `parseMedusaResponse()` schemas (see `data-access-layers`).

### The customer's orders (#123)

- Routes: `GET /api/customers/orders` (`?limit`, `?offset`, a whitelist, newest first) and `GET /api/customers/orders/<orderId>`.
  - Both answer `401` without a cookie, before the query is read or Medusa is asked.
  - Both go through `customerRepository().listOrders()`/`retrieveOrder()` with the token.
- Medusa's `GET /store/orders` is scoped to the token's customer. So the details are the same list with an `id` filter (limit 1), never `GET /store/orders/:id`, which answers any order to whoever knows its id (the confirmation page after a guest checkout relies on that).
- An order that isn't the customer's is a `404`, the same as one that doesn't exist.
- The answers are checked with the hard policy (`app/types/order.ts`). The status fields are plain strings, and `getOrderStatusKey()` (`app/utils/order.ts`) turns the three Medusa statuses into one label, an unknown one reading as "processing".
- Medusa's list route adds `items`, `payment_status` and `fulfillment_status` itself; the details ask for the addresses, shipping method and payments on top.
- **An order is the customer's only if the cart was linked to them.** The browser's Medusa client never authenticates as the customer, so the link comes from Medusa's `findOrCreateCustomerStep`, which attaches a cart to the registered customer whose e-mail it gets. An order placed at checkout with another e-mail is not in the account's list.
- App side:
  - `customerRepository().fetchOrders()/fetchOrder()` (cookie forwarded in the server render, like `me`);
  - `useFetchCustomerOrders(page)` / `useFetchCustomerOrder(id)`;
  - keys under `CUSTOMER_ORDERS_CACHE_PREFIX` (`orders:me:`), which a new order (`usePlaceOrder`), a sign-in, a registration and a sign-out clear, so one customer's orders never outlive their session in the page's cache.

### Where the contract is pinned

- `tests/unit/server/customers-routes.test.ts` pins statuses, bodies, exact `Set-Cookie` over http and https, SDK calls and Sentry events through a real h3 app. Change it there first if the session behaviour is meant to change.
- `tests/unit/server/session-cookie.test.ts` covers the lifetime read from the token.

## Shipping and payment providers

- Inspect current provider IDs and configuration in the project before changing them. Do not assume provider identifiers from examples.
- Keep public client tokens distinct from server-side credentials.
- For InPost/geowidget or other browser SDKs, validate origin/configuration assumptions and provide useful error states.
- When a provider operation or order-creation sequence can fail midway, describe the boundary and verify backend responsibilities rather than inventing frontend-only fixes.

## Verification

- For product display changes, prefer a focused product/list/detail check.
- For cart or checkout changes, test the affected sequence and relevant failure states.
- Use the repository's actual scripts. Do not run full integration/E2E suites by default for unrelated UI edits.

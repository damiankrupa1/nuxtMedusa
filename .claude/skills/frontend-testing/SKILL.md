---
name: frontend-testing
description: Choose and implement proportionate tests for Vue/Nuxt frontend changes. Use when adding behavior, fixing bugs, changing composables/state, or verifying critical storefront flows.
---

# Frontend Testing

## Discover the test setup

- Inspect package scripts, test configuration, existing tests, and installed dependencies first.
- Use the project's established runners and conventions: Vitest for unit and Nuxt-context tests, Playwright for real-browser e2e.
- Do not install a testing framework without discussing it when the project has none.

## Match tests to risk

- Pure formatting or copy change: usually no new test; inspect the diff and validate only if useful.
- Component behavior: test the user-visible behavior and important states.
- Composable/domain logic: test meaningful inputs, outputs, and edge cases.
- API integration: test mapping, loading/error handling, and empty/malformed responses as appropriate.
- Cart/checkout/payment: test the critical happy path and important failure/duplicate-action paths at the layer the repository can reliably test.
- Bug fix: add a regression test when practical and proportionate.

## Test quality

- Assert observable behavior rather than implementation details.
- Cover boundaries and failure states, not only the happy path.
- Keep tests deterministic; avoid real external services unless the test is explicitly an integration test.
- Mock at the boundary, not every internal function.
- Avoid snapshots as the only evidence for complex behavior.

## Vitest projects

- Keep plain tests in `tests/unit/**/*.test.ts`: the `unit` project runs in jsdom without booting Nuxt and loads `tests/setup.ts`. Use it for pure utilities, schemas, services and server helpers.
- Put tests that need real Nuxt composables, middleware, auto-imports, plugins/injections or app-wide component registration in `tests/nuxt/**/*.test.ts`. The `nuxt` project uses `@nuxt/test-utils`' `environment: 'nuxt'`; use `mountSuspended` for components and invoke composables/middleware from a component's setup so Nuxt context is active. Use generated Nuxt imports only when needed; component source can keep its normal `~/` alias.
- Let Nuxt register `App*` and `U*` components in Nuxt tests; do not stub them just to make a component mount. Keep explicit stubs in the plain project when the component contract is not what the test covers. Mock repositories/services at external boundaries and keep all tests offline. In the Nuxt test app, only Nuxt UI and i18n are enabled; Sentry, image and sitemap modules are excluded. The Medusa plugin (`app/plugins/medusa.ts`) loads there; stub `fetch` if a test lets it call out.
- `pnpm test` runs both projects. Vitest's TypeScript checker stays scoped to plain unit tests through `tsconfig.test-unit.json`; `pnpm lint` covers both test trees. Run one file with `pnpm exec vitest run --project unit tests/unit/utils/product.test.ts` or `pnpm exec vitest run --project nuxt tests/nuxt/composables/cms.test.ts`.
- Vitest hoists `vi.mock()` calls. If a mock factory needs a value declared in the test file, create it with `vi.hoisted()`; otherwise keep mock factories self-contained. Use `mockNuxtImport()` for Nuxt auto-imports when the test needs to replace one, and use `registerEndpoint()` for same-origin fetch endpoints rather than a live service. The global Sentry mock in `tests/setup.ts` applies to the plain project; no unit or Nuxt test may call Medusa, Payload, Stripe or another live service.

## Server code (`server/utils`, `server/repository`, `server/api`)

- Nitro auto-imports h3 (`createError`, `isError`, `defineEventHandler`) into server code; unit tests do not. Assign the real ones from `h3` to `globalThis` in the test (see `tests/unit/server/validation.test.ts`, `handler.test.ts`), so status codes and `isError()` behave as in Nitro.
- A test that imports `h3` needs `// @vitest-environment node` at the top: under the default `jsdom` environment h3's `uncrypto` dependency resolves to its browser ESM build, so run those tests in Node.
- A repository in `server/repository` is tested with a fake `$fetch` assigned to `globalThis` (plus the real `createError`): assert the URL, query and options, that the body passes through, and the error mapping. Pass its configuration as an argument instead of stubbing `useRuntimeConfig` (see `tests/unit/server/payload.repository.test.ts`).
- A handler that uses a repository is tested with the repository mocked by `vi.mock('~~/server/repository/...')`: assert the statuses it owns (404, 503, 400) and what it passes on, not the upstream details (see `tests/unit/server/cms-route.test.ts`).
- A Medusa repository takes the request's SDK client as an argument; test it with a plain object of `vi.fn()`s cast to `Medusa` (`import type Medusa from '@medusajs/js-sdk'`) and Medusa failures as the SDK's `FetchError` (see `tests/unit/server/customer.repository.test.ts`). Where the SDK's own behaviour is the point (#82: which requests a login makes), build a real `new Medusa(buildServerMedusaConfig(...))` with the server's config and stub only the network with `vi.stubGlobal('fetch', ...)` in a `node` environment; Vitest then also fails on an unhandled rejection inside the SDK.
- The customer session routes (authentication, high risk) are tested one level higher on purpose: `tests/unit/server/customers-routes.test.ts` sends real requests through an h3 app with h3's own body and cookie helpers and fakes only the SDK client (`serverMedusaClient`, mocked with `vi.mock('~~/server/utils/medusa')`), so it pins the exact `Set-Cookie` header and the SDK calls across both layers. A request over https is simulated with the `x-forwarded-proto: https` header a TLS proxy adds (the `Secure` attribute depends on it), and h3's `getRequestProtocol` must be among the globals the test assigns. Extend it for any change to `server/api/customers/**` or `server/utils/session-cookie.ts`.
- Payload answers used by several tests are in `tests/fixtures/cms.ts` (one complete global per slug, with Payload's own ids and timestamps).

## Mounting components

- In the plain `unit` project, `@vue/test-utils`'s `mount` does not run Nuxt's auto-import/global component registration. Stub `App*` wrappers or Nuxt UI components (`UButton`, `UInput`, ...) explicitly when the plain test intentionally isolates the parent; otherwise put the test in `tests/nuxt/` and use `mountSuspended` so the real components, plugins and injections are present.
- In a plain mount, mock `$t` via `global.mocks` (`{ $t: (key: string) => key }`) whenever the component template calls it directly. In Nuxt tests, use the actual i18n plugin instead of a `$t` stub unless translation output itself is the boundary under test.

## E2E tests (Playwright)

Use `@nuxt/test-utils` only for Nuxt-context Vitest tests. Genuine browser e2e runs on `@playwright/test` (`pnpm test:e2e`, `tests/e2e/`), outside both Vitest projects. Add an e2e spec only for what no unit or Nuxt-project test can see: real navigation, hydration, cookies, headers, CORS and the production build's rules. The runner and its environment are described below; the rules that matter when writing a spec follow.

- Put it in `tests/e2e/specs/<area>/<topic>.spec.ts`, import `test`/`expect` from `~~/tests/e2e/support/fixtures` (not from `@playwright/test`) and use the `gotoHydrated` fixture instead of `page.goto` before interacting (it waits for `useNuxtApp().isHydrating === false`). Helpers are plain functions in `tests/e2e/support/`; no page-object classes.
- No `waitForTimeout` (ESLint error) and no `networkidle`: wait for an assertion, a response or `expect.poll`. Select with `getByRole`/`getByLabel`/`getByText`, using copy from `i18n/locales/*.json` or from the Payload stub; add a `data-testid` (in its own commit) only when no semantic selector is stable. Don't select by Tailwind classes.
- Tag a spec that needs Medusa with `{ tag: '@medusa' }` (needs Stripe: `@stripe`). Untagged specs must pass with no backend at all; `playwright.config.ts` leaves tagged specs out while `E2E_MEDUSA_BACKEND_URL`/`E2E_STRIPE_KEY` is unset. CI runs the `@medusa` specs against a throwaway Medusa with medusaDemo's e2e seed; to run them locally, start that Medusa as in medusaDemo's `docs/e2e.md` (Docker) and pass the `E2E_MEDUSA_BACKEND_URL`/`E2E_MEDUSA_PUBLISHABLE_KEY` its seed prints. Catalog handles, titles and prices come from `tests/e2e/support/test-data.ts` (`priceText()` formats a price like the page does), never hard-coded in a spec; keep that file, the Payload stub and the Medusa e2e seed (`apps/backend/src/scripts/e2e/data.ts`) in sync.
- Checkout specs (`tests/e2e/specs/checkout/`) go through the steps in `tests/e2e/support/checkout.ts` and check the result in Medusa with `storeApi(request)` (`tests/e2e/support/medusa.ts`, Store API with the publishable key, no admin). `manual-payment.spec.ts` (`@medusa`) runs locally. `stripe-card.spec.ts` (`@medusa` + `@stripe`) runs **only in GitHub Actions**, where `e2e.yml` passes the repository secrets `E2E_STRIPE_KEY` (`pk_test_`) and `E2E_STRIPE_SECRET_KEY` (`sk_test_`, as the e2e-medusa action's `stripe-secret-key`); locally and on fork PRs it is left out. Never look for, print or copy those keys; a `@stripe` spec records no trace (`test.use({ trace: 'off' })` at file level), because a trace would keep the PaymentIntent's client secret and the key. Use Stripe's documented test cards, and don't depend on Stripe webhooks.
- The seed has no product images on purpose. Call `trackPageErrors(page)` (`tests/e2e/support/page-errors.ts`) before the navigation and assert `errors()` is empty, so an uncaught exception, a console error or a broken image (an `<img src="undefined">`) fails the spec.
- Each test makes its own data (its own cart, its own customer) so tests can run in parallel in any order. Don't depend on another test's state.
- Editorial content comes from the local Payload stub (`tests/e2e/support/payload-stub.ts`), which has no CORS headers on purpose; don't add them, and don't call Payload from a spec's page directly. Use `trackPayloadRequests(page)` to assert the browser only reaches it through `/api/cms`.
- Never use production services or keys: the run refuses a Stripe key other than `pk_test_`, production Medusa/Payload hosts and a Sentry DSN (`tests/e2e/support/safety.ts`, unit tested in `tests/unit/e2e/safety.test.ts`). Stripe is test mode only, InPost the sandbox.
- A regression spec must be shown to fail without the fix: revert the fix locally, run it, restore the fix (the #42 spec does, by changing `fetchGlobal()` back to a direct Payload call).
- Run one spec with `pnpm test:e2e tests/e2e/specs/seo/robots.spec.ts`. Every run rebuilds the app (about a minute); set `E2E_SKIP_BUILD=1` to reuse `.output` while you iterate on specs only, and rebuild after any change to `app/` or `server/`.

### Runner boundary and environment

- Don't use `@nuxt/test-utils/e2e`: `vitest.config.ts` sets `NUXT_TEST_UTILS`, which strips the Sentry, image and sitemap modules from the Nuxt config, and the CDN-cache/SSR rules only exist in a production build. Playwright (`@playwright/test`, pinned like Vitest, issue #45) gives the Chromium/WebKit/Firefox matrix, independent traces and a `webServer` lifecycle.
- Specs are never matched by Vitest (`tests/e2e/specs/<area>/*.spec.ts`); helpers are `env.ts`, `test-data.ts`, `payload-stub.ts`, `fixtures.ts`, `network-guard.ts`, `page-errors.ts`, `safety.ts`, `checkout.ts` and `medusa.ts` in `tests/e2e/support/`. Imports use `~~/` and `~/` like everywhere else.
- **App under test.** `playwright.config.ts` runs `pnpm build && pnpm preview` as its `webServer` (so the build happens in one place, with one environment), health-checks `/robots.txt` and tests `http://127.0.0.1:3100`. `E2E_VERBOSE=1` shows the build log and `E2E_ALL_BROWSERS=1` adds Firefox and WebKit. With `E2E_SKIP_BUILD=1` it is your job to know `.output` was built with the current e2e environment.
- **Environment.** The suite reads only `E2E_*` variables (`E2E_MEDUSA_BACKEND_URL`, `E2E_MEDUSA_PUBLISHABLE_KEY`, `E2E_STRIPE_KEY`, `E2E_APP_PORT`, `E2E_PAYLOAD_STUB_PORT`, catalog handles in `test-data.ts`).
  - It sets every variable the build reads (`appEnv` in `env.ts`), empty ones included, so neither a shell's `NUXT_PUBLIC_*` nor `.env` reaches the e2e build.
  - The Medusa URL and the image host list are build-time values, which is another reason the build lives in the `webServer`.
  - `assertSafeE2eEnvironment()` stops the run before any build with a Stripe key other than `pk_test_`, a Medusa/Payload URL on a production host (`PRODUCTION_HOST_MARKERS` in `safety.ts`) or a Sentry DSN/auth token (also when only set in the calling shell). Add a new production host there.
  - Never point the suite at production data; Vercel previews must not use the production Medusa either.
- **Backends.**
  - Payload is always the local stub (`startPayloadStub()`, started by `globalSetup`), which serves the shapes of `tests/fixtures/cms.ts` with the handles from `test-data.ts`. Like the real Payload, it sends no CORS headers.
  - Medusa is the only real backend. Specs that need it carry `{ tag: '@medusa' }` (Stripe: `@stripe`) and are left out through `grepInvert` while `E2E_MEDUSA_BACKEND_URL` (`E2E_STRIPE_KEY`) is unset, so `pnpm test:e2e` still passes with the backend-free specs.
  - In GitHub Actions that Medusa is ephemeral (`docs/ci.md`). The publishable key is new on every fresh database, so never hard-code it.
  - Payment flows use Stripe test mode and InPost's sandbox. No spec depends on Stripe webhooks; BLIK, Przelewy24 and the InPost picker aren't covered.
  - `checkout/manual-payment.spec.ts` (`@medusa`) runs the guest checkout with `pp_system_default`, including a double click on "place order" that must send one cart completion. For `stripe-card.spec.ts` (success, declined and 3D Secure with Stripe's test cards) see the checkout bullet above; without both repository secrets it is left out.
- **Retries and artifacts.** Retries only on CI (1); a test that passes on retry is reported as flaky, not hidden. `trace: 'on-first-retry'`, `screenshot: 'only-on-failure'`. Reports go to `playwright-report/`, artifacts to `test-results/` (both git- and Prettier-ignored).
- **The #42 regression** (`specs/home/cms-sections.spec.ts`, `@medusa`) is guarded by `trackPayloadRequests()`: the browser must never call Payload itself, only `/api/cms`. It fails when `fetchGlobal()` is changed back to call Payload directly.

## Execution policy

- Run the narrowest relevant test first.
- Expand to typecheck/lint/build/full suite only when risk or scope warrants it.
- Do not run a test suite that is not configured or invent npm/pnpm scripts. Read the actual `package.json`.
- Report exact commands and outcomes. Clearly distinguish tests added, tests run, and tests not run.

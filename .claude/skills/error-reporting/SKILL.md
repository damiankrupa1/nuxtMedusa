---
name: error-reporting
description: 'How the storefront reports errors to Sentry through captureError() (@sentry/nuxt): where an error is reported once, the context keys that become tags, which 4xx errors stay breadcrumbs, privacy scrubbing (scrubSentryEvent, SENSITIVE_KEY, SECRET_PATTERNS), DSN/release/source map settings. Use when adding or changing error handling, a new external call (Medusa, Payload, Stripe, InPost), a captureError() context, Sentry configuration or the NUXT_PUBLIC_SENTRY_* variables.'
---

# Error reporting (Sentry)

Errors are reported once, where they come from an external system, through `captureError()` (`app/utils/capture-error.ts`). Composables and components don't log errors; they only turn them into UI state. Don't name a function `reportError`: that is a browser global.

`captureError(error, context)` is the only place that talks to Sentry (`@sentry/nuxt`, which supports Nuxt >= 3.7 and so our Nuxt 4; `@sentry/vue` + `@sentry/node` would mean wiring the Nitro hooks by hand). Call sites don't change when the setup does.

## Where an error is reported

- `apiRepository()`'s `request()` (Medusa calls from `app/`).
- `stripeRepository()` and the InPost Geowidget loader.
- `server/repository/payload.repository.ts`: a failed Payload request, `source: 'payload'` + `cms_global`. Its 502 carries the reported error as `cause` (see below).
- `cms.repository.ts`'s `fetchGlobal()`, only what the server can't have seen:
  - a request that got no answer from the proxy (network, offline, abort);
  - with `type: 'invalid_response'`, a global that doesn't match its schema. It is reported once per distinct failure per server instance or page load via `shouldReportOnce()` (`app/utils/report-once.ts`), because it would otherwise repeat on every render. The event lists the zod `issues` as paths, codes and messages in `extra`, never the received content.
- Medusa's `type: 'cart'` answer in `usePlaceOrder()`.
- `parseMedusaResponse()`'s soft path: a Medusa answer that doesn't match its schema (`source: 'medusa'`, `type: 'invalid_response'`, `response: <label>`, the issues in `extra`), once per distinct failure via `shouldReportOnce()`, like Payload. Its hard path reports nothing itself: the handler wrapper or `request()` reports the thrown error once, and `request(promise, check)` tags it `type: 'invalid_response'`.
- The draft preview's session check and draft requests that got no answer, as a new error without the token (see the `draft-preview` skill).
- `defineWrappedResponseHandler()` for the server API routes (`source: 'server-api'`).

## Off without a DSN

- `sentry.client.config.ts` / `sentry.server.config.ts` (project root, loaded by the `@sentry/nuxt/module` in `nuxt.config.ts`) call `Sentry.init` only when `buildSentryOptions()` (`app/utils/sentry.ts`) gets a DSN.
- Without one, `captureError()` only logs to the console. Local dev and tests are the same: `tests/setup.ts` mocks `@sentry/nuxt` for the plain project, and the Nuxt test configuration omits the Sentry module.
- With a DSN it logs to the console in development only.

## Environment

All optional; empty means Sentry is off and errors only go to the console.

- `NUXT_PUBLIC_SENTRY_DSN`: the DSN (public by design). Use the same Sentry organization as the Medusa backend and admin (damiankrupa1/medusaDemo#18), as its own project.
- `SENTRY_DSN`: server-only DSN, defaults to the public one.
- `NUXT_PUBLIC_SENTRY_ENVIRONMENT`: defaults to Vercel's `VERCEL_ENV`, then `NODE_ENV`.
- `NUXT_PUBLIC_SENTRY_RELEASE`: defaults to `VERCEL_GIT_COMMIT_SHA`.
- `NUXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE`: 0-1; empty keeps tracing off. Every traced request adds function time and Sentry quota on Vercel, so start low.
- `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN`: build time only, for the source map upload. Keep them in Vercel/CI secrets, never as `NUXT_PUBLIC_*`.

## Context becomes tags

- `source` -> `source`, `type` -> `error_type`, `code` -> `error_code`, `declineCode` -> `decline_code`, `global` -> `cms_global`; any other key goes to `extra`. Reuse these keys in new call sites.
- `server/utils/handler.ts` reports with `source: 'server-api'` and passes the original error as `cause`, so Sentry's Nitro hook doesn't report the rethrown H3 error again.
- `payloadRepository()` does the same. `captureError()` marks the error it gets as captured (`__sentry_captured__`, set by Sentry's `captureException`), and the hook skips an H3 error whose `cause` carries that mark. Without it a Payload failure is two events: the hook's (an unhandled Nitro error, no `source`/`cms_global` tags) and the client's.
- The regions' 502 for an invalid answer relies on the same mark: `parseMedusaResponse()` hands out the same reported error for every repeat, so a repeat is skipped by the hook as well.
- The cause is a plain `Error` without a `status`, so `isExpectedError()` doesn't turn a Payload 404 (a wrong URL or a missing global is ours to fix) into a breadcrumb.
- `fetchGlobal()` leaves a proxy answer (any HTTP status) unreported because the server did. That assumes the server always reports, so `enableNitroErrorHandler: false` would make those failures (and any other 5xx) invisible.

## Expected errors don't alert

- `isExpectedError()` treats a 4xx from Medusa/h3 and a Stripe `card_error`/`validation_error` as the shopper's to fix. They become an `info` breadcrumb on the next real event, not an event.
- 408 and 429 are not expected. A 429 stays an event because the storefront's server calls Medusa from Vercel's shared addresses, so a limit that hits the server locks every shopper out (#91).
- The `@sentry/nuxt` module itself already skips Nuxt errors with a 3xx/4xx status (404 pages via `showError`) and Nitro errors below 500.

## What the module covers by itself

- Vue/Nuxt component errors (`vue:error`, `app:error`), unhandled exceptions and rejections in the browser, and unexpected Nitro errors (SSR render errors, 5xx).
- Don't add a second hook for those. An error that is both passed to `captureError()` and then left uncaught can be reported twice.

## Privacy

The shop handles customers, addresses and cards.

- `sendDefaultPii: false`. `scrubSentryEvent()` (`beforeSend`) drops the user, cookies (incl. `medusa_jwt`), request body and query string (the Przelewy24 return carries the PaymentIntent client secret), and keeps only `user-agent`/`accept`/`accept-language`/`host` headers.
- It masks e-mails, bearer tokens, JWTs, Stripe secrets and Medusa cart/order/customer ids in messages, URLs and breadcrumbs.
- It replaces the value of keys such as `email`, `phone`, `address`, `cart`, `customer`, `card`, `locker`, `token` in `extra` and breadcrumb data.
- SDK-generated `contexts` and stack frames are not filtered.
- Never put customer, cart, address or payment data in a `captureError()` context. The filter is a safety net, not a licence.
- Extend `SENSITIVE_KEY`/`SECRET_PATTERNS` in `app/utils/sentry.ts` (with a test) when a new kind of data appears.

## Release, environment and source maps

- `release` is `VERCEL_GIT_COMMIT_SHA` (build time for the client, runtime for the server) and `environment` is `VERCEL_ENV`, unless the `NUXT_PUBLIC_SENTRY_*` overrides are set. Tracing is off unless the sample rate is set.
- Without `SENTRY_AUTH_TOKEN` no source maps are generated or uploaded. With it set at build time (`nuxt.config.ts` `sentry.sourcemaps.disable` is otherwise `true`), the module generates `hidden` maps (no `sourceMappingURL` in the bundles), uploads them for the release and deletes them from `.output` afterwards, so they are never served publicly.
- Not verified in CI yet: check one stack trace in Sentry after the first deploy with a token.

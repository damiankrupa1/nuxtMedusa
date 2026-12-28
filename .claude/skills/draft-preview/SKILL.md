---
name: draft-preview
description: 'The editor draft preview of unpublished Payload content on the storefront (#53): /api/preview entry, the preview token (HS256 JWT, jose), POST /api/preview/session, /api/preview/cms/<slug>, ?preview pages that stay out of every cache, preview headers and frame-ancestors, usePreview(), the :preview cache keys, the banner, exit and expiry, Live Preview. Use when touching anything under server/api/preview, server/plugins/preview.ts, app/plugins/preview.client.ts, app/composables/preview.ts, the preview env variables (NUXT_PAYLOAD_PREVIEW_*), or when a change could make a draft reach a cache or the server render.'
---

# Draft preview (#53)

Editors see unpublished Payload drafts on the real storefront from Payload's Preview button and Live Preview pane (Payload side: simple-landing-page-nuxt#20, PRs #26/#30). What Payload must provide (entry link, token claims, draft read, frames, Live Preview messages) is the contract in `payload-backend-todo`, "Draft preview"; change both repos together.

A preview page is first rendered with the published content and switches to the drafts once the app has hydrated.

## The rule

**The server never renders a draft and never stores one in any cache.** Drafts are fetched only by the browser, from `/api/preview/cms/<slug>`, which is not cached. A page request with `?preview` is an ordinary render of the published content that is kept out of the CDN. Each layer below holds on its own.

## Environment

Private runtime config, read at runtime (nothing is baked into the build), never `NUXT_PUBLIC_*`.

- `NUXT_PAYLOAD_PREVIEW_SECRET`: at least 32 characters, the same value as `PREVIEW_SECRET` in Payload.
- `NUXT_PAYLOAD_PREVIEW_API_KEY`.
- `NUXT_PAYLOAD_PREVIEW_API_KEY_COLLECTION`: default `service-users`.
- `NUXT_PAYLOAD_PREVIEW_FRAME_ANCESTORS`.
- Not configured (empty or short secret, empty API key): `/api/preview/**` is a 404 (still `no-store`), and `?preview` pages keep the default `frame-ancestors`.

## Server side

1. **Entry** `GET /api/preview?token=<JWT>&locale=<en|pl>&path=/&global=<slug>` (`server/api/preview/index.get.ts`, the link Payload builds):
   - parses the query (`previewEntryQuerySchema` in `app/types/preview.ts`, 400);
   - verifies the token and that its `locale`/`global` claims match the query (401 with a plain-text reason, readable in Payload's frame; never a fallback to anything);
   - maps the locale to a country (`pl` -> `pl`, `en` -> the first other region country by name, else `appConfig.defaultCountry`);
   - answers `302` to `/{cc}{path}?preview=1#token=<JWT>`.
   - The token moves to the fragment, so the page request and everything after it carry no token. Only this first request has it in its query string, because that is how Payload builds the link, so it reaches access logs (Sentry drops query strings and masks JWTs).
2. **Token** (`verifyPreviewToken()`, `server/utils/preview-token.ts`, `jose`):
   - HS256 only (`none`, RS256, HS512 refused);
   - `iss: payload-cms`, `aud: storefront-preview`, `sub`, `iat`, `exp` required;
   - ±60 s clock tolerance;
   - lifetime (`exp - iat`) at most 2 h (Payload issues exactly 2 h, quantised to the hour);
   - no `iat` in the future;
   - secret of at least 32 characters.
   - After the entry, the browser sends it only in the `x-preview-token` header, never in a query.
3. **`POST /api/preview/session`** answers `{ expiresAt }` for a valid token, else 401.
4. **`GET /api/preview/cms/<slug>`** checks the token first (401), then the `CMS_GLOBAL_SLUGS` allow-list (404), the Payload URL (503) and `locale`/`depth` (400). Then it calls `payloadDraftRepository().fetchDraftGlobal()`: `draft=true`, `Authorization: <collection> API-Key <key>`, same timeout and 502 mapping as the public call.
   - Both are plain `defineEventHandler`s. Never wrap a preview route in `defineCachedEventHandler`: `preview-cms-route.test.ts` and `preview-leak.test.ts` fail if you do.
5. **The public proxy can't ask for a draft.**
   - `server/api/cms/[slug]` parses a whitelist without `draft`.
   - `payloadRepository().fetchGlobal()` sends no credentials.
   - Nitro's cached handler hands no request headers to it (no `varies`).
   - Only the preview route reads the API key.
6. **Headers** (`server/plugins/preview.ts`, `buildPreviewHeaders()` in `server/utils/preview.ts`).
   - Every response to a preview request gets `Cache-Control: private, no-store`, `X-Robots-Tag: noindex, nofollow`, `Referrer-Policy: no-referrer`, and loses `CDN-Cache-Control`, `Vercel-CDN-Cache-Control` and `Surrogate-Control`.
   - A preview request is a path under `/api/preview`, or any URL with a `preview` query parameter. The URL decides, not a valid token.
   - Applied on the `request` hook, on `beforeResponse` and on `render:response`. The preview routes set them themselves too.
   - `routeRules` add `cache-control`/`x-robots-tag` for `/api/preview` and `/api/preview/**`, and both cdn-cache plugins skip `?preview`.
   - While the preview is configured, the response also replaces the default `frame-ancestors 'self'` with `'self'`, the Payload origin and `NUXT_PAYLOAD_PREVIEW_FRAME_ANCESTORS`. The rules for that are in `frontend-performance-seo`, "Security headers"; https origins only, `http://localhost` only in dev, no wildcards, invalid entries dropped.
7. **Payload** returns drafts only to an authenticated caller. An anonymous `?draft=true` gets the published version (Payload's `read` access, simple-landing-page-nuxt#26). A wrong API key also gets the published version, without an error: when a preview shows no drafts, check the key first.

Never log the token or the API key or put them in a `captureError()` context. `SENSITIVE_KEY` filters `token`/`api_key`, and `SECRET_PATTERNS` mask JWTs and `API-Key <key>`.

## In the browser

Files: `app/plugins/preview.client.ts`, `usePreview()` in `app/composables/preview.ts`, helpers in `app/utils/preview.ts`, `previewRepository()`, `AppPreviewBanner`.

### Token handover

- The plugin reads `#token=` and removes it from the address bar with `history.replaceState` (`removePreviewTokenFromAddressBar()`). It also removes it from vue-router's `history.state.current`, which the router would otherwise write back into the URL on the next navigation.
- It runs with `order: -25`, before `nuxt:router` (`enforce: 'pre'`, -20), which reads the URL when it is created. So the router, the route middleware and anything reading the route never see the token. A second pass on `app:created` covers the opposite order.
- `?preview=1` stays in the URL, so a reload is again `no-store` and frameable.

### Where the token lives

- In `useState('preview')` (`{ status: 'active', token, expiresAt }`, client only) and in `sessionStorage` (`payload-preview`, `{ token, expiresAt }`): per tab, never sent to a server, gone with the tab, and a reload of the preview tab keeps the preview.
- Never a cookie, a query parameter or the SSR payload.
- The stored token is also used on a load without `?preview` (a client-side navigation drops the marker, a reload then has none). That page is the ordinary published render; the drafts again come only from the browser.
- It is removed on exit, on expiry and on a 401.
- The status values are the `PREVIEW_STATUS` constants in `app/types/preview.ts`.

### Start

- After hydration (`onNuxtReady`) the plugin calls `usePreview().start(token)`: `POST /api/preview/session` with the header, then `active`.
- The state is `expired` for a refused token, a session check without an answer, or a `?preview` page with no token at all.
- The state is `off` on the server and during hydration, so neither the server render (CDN-cached or not) nor the hydrated markup depends on it.

### Drafts

- Every CMS composable goes through `useCmsAsyncData()`. It switches the cache key to `<key>:preview` (`cms:navigation:pl:preview`) and passes `{ token }` to the fetcher together, from the same state, so a draft never lands under a published key. The key change makes Nuxt fetch the drafts.
- `fetchGlobal()` with a preview request calls `/api/preview/cms/<slug>` with `x-preview-token` and `cache: 'no-store'`, in the browser only.
- Without a token (expired) it fetches nothing, never the published version.
- A 401 is thrown as `createPreviewUnauthorizedError()` (a new error, without the request and its token header). The composable calls `expire()` and renders no section.
- A draft that doesn't match its schema is not reported, since Payload saves drafts without validating them (its default `versions.drafts.validate: false`). Its section is hidden, as it would be when published.

### Expiry

- A timer sets `expired` at `expiresAt`, before a request gets the 401.
- While `expired` the keys stay `:preview`: drafts already loaded stay, sections that weren't loaded stay empty, and nothing falls back to the published content, a silent fallback the editor would take for the draft.
- The banner says so and offers the exit.

### Banner

- `AppPreviewBanner` (`app/components/app/preview-banner.vue`, in `app.vue` above every layout): an `aside` labelled "Draft preview" with a `role="status"` line (active, with the end time, or expired) and an "Exit preview" button.
- Rendered only while the state is not `off`, so never on the server.
- No design exists; it uses `bg-color-accent` to stand apart from the ink announcement bar.

### Exit

- `usePreview().exit()` first clears the `:preview` entries (`clearNuxtData(isPreviewCacheKey)`). Nuxt starts a new key from the old key's data, so without it the published key would hold the draft until the published fetch returned.
- Then it resets the state and `sessionStorage` and drops `?preview` with `router.replace`. There is no reload, so it also works in Payload's frame, where a page without `?preview` can't be framed.
- The composables then fetch the published content.

### Live Preview

- In Payload's Live Preview frame (or a window it opened), the plugin posts `{ type: 'payload-live-preview', ready: true }` to the Payload origin (`NUXT_PUBLIC_PAYLOAD_URL`'s origin, never `*`).
- On a `payload-document-event` message from that origin and that window it refetches the `:preview` keys (debounced 300 ms). The message content isn't used, and Payload's unsaved form state isn't merged in: the preview shows the last saved draft (autosave makes that close to live).

### Sentry

- The browser side reports only a request without an answer. `previewRepository()`: `source: 'preview'`. A draft: `source: 'payload'`, `cms_global`, `draft: true`.
- Always as a new `Error` without a `cause`, because the fetch error carries the request headers and so the token.

## Tests

- `tests/unit/utils/preview.test.ts`, the draft cases in `tests/unit/repository/cms.repository.test.ts`, `tests/unit/repository/preview.repository.test.ts`.
- `tests/nuxt/composables/preview.test.ts` (keys, 401, exit; fails if the exit stops clearing the drafts first or the key stops changing) and `tests/nuxt/components/preview-banner.test.ts`.
- The preview tests share `tests/unit/server/preview-harness.ts`, which runs handlers and plugins on a real h3 app and mints tokens the way Payload does.
- `removePreviewTokenFromAddressBar()` is unit tested. The plugin's wiring (its order before the router, the timer, `postMessage`) is not covered by an automated test.

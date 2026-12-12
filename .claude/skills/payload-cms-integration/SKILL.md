---
name: payload-cms-integration
description: 'How the storefront consumes Payload CMS: cms.repository.ts fetchGlobal(), the same-origin /api/cms/[slug] proxy, CMS_GLOBAL_SLUGS, the zod schemas in app/types/cms.ts, useCmsAsyncData cache keys, the no-static-fallback rule, cms.service.ts, Payload image hosts and NUXT_PUBLIC_PAYLOAD_URL. Use when adding or changing a CMS fetcher or global, a component that shows editorial content (header nav, footer, home sections, information pages), the Payload proxy or CMS errors. The contract Payload itself must meet is in payload-backend-todo; the draft preview is in draft-preview.'
---

# Payload CMS integration

Editorial/marketing content with no commerce meaning is served by a separate Payload CMS instance: the header's `primaryNav`, the footer's help/world/legal links and contact/social details, and most of the home page (campaign hero, brands row, studio story, journal, and the Medusa-backed category-tiles/shop-the-look sections). `missing-cms-content` lists what is left. The Payload side of every global is in `payload-backend-todo`; the draft preview is in `draft-preview`.

Medusa remains the only source of truth for products, prices, stock, cart and orders. Payload never duplicates that data.

## Layers

- The shape is repository -> composable like the rest of the app: `app/repository/cms.repository.ts` -> `app/composables/cms.ts`.
- Two sections (`CategoryTiles`, `ShopTheLook`) curate real catalog items by handle, so they go through `app/services/cms.service.ts`: composing a Payload fetch with a Medusa category/product-by-handle lookup is the business logic the service layer exists for.
- Every other CMS fetcher has no such cross-domain logic and skips the service layer, same as `category`/`collection`.

## The same-origin proxy

- Payload's globals are public read-only, but Payload sends no CORS headers for the storefront, so the browser can't call it. Server renders worked while every client-side navigation failed and, via `fetchGlobal()`'s catch, made the section vanish.
- `cms.repository.ts`'s `fetchGlobal()` therefore calls the same-origin proxy `server/api/cms/[slug].get.ts`.
- The proxy accepts only slugs in `CMS_GLOBAL_SLUGS` (`app/types/cms.ts`). `fetchGlobal()` takes only a `CmsGlobalSlug`, so forgetting a new slug is a type error.
- `locale`/`depth` are validated by `cmsGlobalQuerySchema` through `server/utils/cms.ts` (a 400 with the issues).
- It is a `defineCachedEventHandler` (60 s + SWR).
- It calls `payloadRepository(payloadUrl).fetchGlobal()` (`server/repository/payload.repository.ts`, see `data-access-layers`) with `runtimeConfig.public.payloadUrl` (env `NUXT_PUBLIC_PAYLOAD_URL`).
- No admin/API key is involved. The draft preview's key is used only by `payloadDraftRepository()`.
- The public proxy never sends credentials or `draft`: `payloadRepository().fetchGlobal()` builds its query from `locale` and `depth` only.
- The repository strips trailing slashes from the base URL and aborts an upstream request after 5 seconds. An upstream timeout or error (a Payload 404 included) is a 502.
- The 502 is reported once by `payloadRepository()`; `fetchGlobal()` doesn't repeat it (see the `error-reporting` skill).

## Schemas

- Every global is parsed with its zod schema in `app/types/cms.ts` (`cmsNavigationSchema`, ...), passed to `fetchGlobal()` by its fetcher. The `Cms*` types are inferred from the schemas, so schema and type can't drift.
- Every field is required unless the schema says otherwise. The explicit exceptions: an image's `alt` (`''` when missing) and the footer's `contact`/`social` (each text `null` when empty, the whole group `null` when nothing is entered).
- Unknown fields (Payload's ids, timestamps) are stripped.
- A global that doesn't match (a renamed field, an image fetched with `depth=0`) is treated like a missing one.

## Outage, no fallback

- A Payload outage, an unconfigured URL or an invalid global must never break a page. `fetchGlobal()` catches and returns `null`.
- The failure is reported by `payloadRepository()` on the server. `fetchGlobal()` itself reports via `captureError({ source: 'payload', ... })` only when the proxy gave no answer or the global is invalid.
- There is deliberately **no static fallback content**: no i18n copy, no bundled images, no hard-coded handles. A component whose global is `null` renders nothing for that section (`v-if` on its root; for the footer columns and contact block, on the block itself), rather than erroring or showing stand-in content.
- Only fixed UI chrome that is not in the Payload contract (footer column headings, tagline, "shopping" column) stays in i18n.
- Don't re-add a fallback in a component; fix the content in Payload.
- The information pages (#107, #121) follow the same rule: their copy is a Payload global per page, and a page with no published copy answers 404 rather than showing stand-in text (see `frontend-performance-seo`, "Information pages").

## Images

- Payload's image URLs may point at a bucket host (Payload's `S3_FILE_URL`) instead of the Payload origin.
- `nuxt.config.ts` allow-lists the Payload host plus the comma-separated hostnames in `NUXT_PUBLIC_PAYLOAD_IMAGE_HOSTS` for `@nuxt/image`. An unlisted host still renders but unoptimized.

## Cache keys

- Cache keys follow the colon-delimited convention: `` `cms:navigation:${locale}` ``, `` `cms:footer:${locale}` ``.
- In the draft preview every one of them gets `:preview` appended (`toCmsCacheKey()`). A new CMS composable must go through `useCmsAsyncData()` in `app/composables/cms.ts` to get that.

## Adding a global

1. Add the slug to `CMS_GLOBAL_SLUGS` and a zod schema in `app/types/cms.ts`.
2. Add the fetcher in `cms.repository.ts` and a composable that uses `useCmsAsyncData()`.
3. Add the matching entry to `payload-backend-todo` in the same change, so the contract never drifts from the fetcher.
4. Render nothing when the global is `null`.

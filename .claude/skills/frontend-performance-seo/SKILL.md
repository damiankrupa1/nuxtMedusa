---
name: frontend-performance-seo
description: 'Improve Nuxt storefront performance, Core Web Vitals, rendering behavior, CDN caching (routeRules, cdnCache), technical SEO (sitemap, robots.txt, canonical/hreflang, JSON-LD, information pages) and response security headers (frame-ancestors, CSP, Permissions-Policy). Use when changing images, data fetching, rendering, metadata, routing, page performance, a page that opts into the CDN cache, a header, a CSP source or a new third-party script.'
---

# Frontend Performance and SEO

## Measure before optimizing

- Identify the user-visible problem and available measurements first.
- Inspect the current rendering/data-fetching path and existing Nuxt configuration.
- Avoid speculative optimization or adding dependencies without evidence.
- Run Lighthouse/PageSpeed or browser profiling only when available and relevant; do not claim a score without a real measurement.

## Performance

- Preserve SSR and avoid hydration mismatches.
- Prevent duplicate API calls and unnecessary reactive work.
- Use responsive image sizing, appropriate formats, and lazy loading for below-the-fold images; avoid lazy-loading the main LCP image when that harms loading.
- Reserve image/media dimensions to reduce layout shift.
- Keep client JavaScript lean; avoid shipping large libraries for small tasks.
- Use caching/revalidation only when data freshness and personalization requirements are understood.
- Consider loading, error, and empty states without causing layout instability.

## Rendering and CDN cache

`nuxt.config.ts` forces SSR (`{ ssr: true }`) for `/**/products/**`, `/**/collections/**`, `/**/categories/**`, `/**/account`, `/**/store`, `/**/cart`, `/**/checkout`. Keep new commerce-critical routes consistent with this if they need SEO/SSR. Nuxt 4.6 declares `ssr` in generated Nitro route-rule types, so no local augmentation is needed.

### Which pages are cached

- Catalog pages (the `/[countryCode]` home, `store`, `products/[handle]`, `categories/[handle]`, `collections/[handle]`), `search` and the information pages (`INFO_PAGES`) opt in with `definePageMeta({ cdnCache: true })`.
- `search` is not indexed (`noindex, follow`) but is cached all the same: its render depends only on the URL (`?q=`, `?page=`), never on a cookie. The CDN keys the cache by the full URL, so every distinct `?q=` is a separate entry anyone can create. That only costs cache space, since each entry is the same public render for everyone.
- Don't opt in cart, checkout, account or order pages.
- A page that opts in must render the same for every visitor on the server: no cookie reads or writes during SSR, and anything per-visitor (cart, account state) stays client-only (`<ClientOnly>`).
- `useFetchCustomer()` follows this by itself (browser only on a `cdnCache` page, see `medusa-storefront`, "Customer session"). A new fetcher that forwards cookies with `useRequestFetch()` must do the same.

### How it is applied

- `app/plugins/cdn-cache.server.ts` marks such requests, and `server/plugins/cdn-cache.ts` adds `CDN-Cache-Control: max-age=60, stale-while-revalidate=300`.
- Only to `200` responses without `Set-Cookie`, so redirects, errors and personalised responses are never shared.
- Neither shares a preview request (`?preview`, see `draft-preview`): both skip it, and `server/plugins/preview.ts` makes it `private, no-store` and strips any CDN header.

### What is never marked

- **A page that failed, and its error page (#66).** Nitro renders the error page as a request of its own to `/__nuxt_error` for the failed URL, so it resolves the same opted-in route and reaches the render hook with status `200`. The real status (a 500, or the 404 of `useNotFoundWhenMissing`) is applied afterwards to the response that carries the page, which no hook sees. So `app/plugins/cdn-cache.server.ts` skips a render with `payload.error` or `ssrContext.error`, and `server/plugins/cdn-cache.ts` skips the `/__nuxt_error` request itself.
- **A page whose data didn't load (#75).** A failed `useLazyAsyncData` doesn't fail the render, so with Medusa down (or regions still in the Nitro cache and the catalog calls failing) the home, store, category, collection and search pages answer `200` with empty sections. The page plugin skips a render with any entry set in `payload._errors` (Nuxt's per-key async-data errors), so such a page is still served but never shared. The status stays `200` on purpose, because a 5xx would mean deciding per page which data is essential.
- A missing handle is not a failure (its fetch succeeds with `null`) and keeps its 404 from `useNotFoundWhenMissing`.
- Payload failures don't count: `fetchGlobal()` returns `null` without an error, so a page with a missing CMS section is still shared.

### Don't

- Don't prerender catalog pages: `_payload.json` froze product data at build time, so catalog changes in Medusa only showed up after a redeploy.
- Don't use `isr`/`swr` route rules for them: Nitro's Vercel ISR only handles literal path prefixes (ours start with a dynamic country code) and doesn't pass the query string (`page`, `sortBy`) to the render.

## Technical SEO

- Use unique, accurate page titles and descriptions.
- Follow the project's canonical URL, localized route, and hreflang conventions (below).
- Ensure indexable product/category pages have meaningful server-rendered content where appropriate.
- Verify robots, sitemap, canonical, and structured data against the actual route model before changing them.
- Do not generate duplicate metadata or invent product facts, prices, ratings, or availability.

### Sitemap

- `@nuxtjs/sitemap` (9.1.x, the Nuxt 4-compatible line) serves `/sitemap.xml` from a single source, `server/api/__sitemap__/urls.get.ts`.
  - It reads the countries from the cached `/api/regions` handler and walks Medusa's product/category/collection lists (`listAllPages`, `server/utils/pagination.ts`) via `medusaRepository().listSitemapCatalog()`.
  - Then `buildCatalogSitemapUrls()` (`app/utils/seo.ts`) emits home, store and every product/category/collection page per country.
- The source is a `defineCachedEventHandler` (10 min, SWR) on top of the module's own 10-minute source cache. Failures aren't cached.
- The `pages/` scan is off (`excludeAppSources: true`). A new indexable page type must be added to `buildCatalogSitemapUrls()`.
- `app/utils/seo.ts` is also imported by the sitemap source in `server/`, so it imports its own dependencies explicitly.

### robots.txt

- `server/routes/robots.txt.ts` (there is no `public/robots.txt`), rules in `server/utils/robots.ts`.
- It disallows cart, checkout, account, wishlist and order pages for every country and points to the absolute sitemap URL. Those pages also carry `robots: noindex`.

### Canonical and hreflang

- `useCountrySeoLinks()` (`app/composables/seo.ts`) on every indexable page (home, store, product, category, collection) adds the canonical link, one `hreflang` alternate per region country and `x-default` (= `appConfig.defaultCountry`), plus `og:url`.
- hreflang is `<locale>-<COUNTRY>` with the locale from `getLocaleFromCountryCode()`, the same mapping the region middleware uses for i18n (`pl-PL`, `en-DE`, ...).
- Only `?page=N` (N > 1) is kept in those URLs; sorting and other params share the canonical.
- By-handle pages pass `() => !!data.value`, so their 404 doesn't emit a canonical.
- Countries come from the `countries` payload the middleware loaded. Nothing reads cookies, so CDN-cached pages stay shareable.

### Information pages (#107, #121)

The footer's help, "Świat Fashion" and legal pages.

- The structure lives in `INFO_PAGES` (`app/utils/info-pages.ts`): route, `status`, footer `group`, `toc`, `contact`, and the Payload `slug`.
- The copy is one Payload global per page (`info-*`, `CMS_INFO_PAGE_SLUGS` in `app/types/cms.ts`, one schema, `useFetchInfoPage()`; contract in `payload-backend-todo`).
- A page reads its global with `useInfoPage()`, then awaits `ready` and calls `notFoundWhenMissing()` like the by-handle pages.
- A page whose global has no published copy answers 404, without a Sentry report. Payload answers `{}` before the first publication, after "Unpublish", and for the four legal pages until the owner writes them.
- A `?preview` request or an active draft preview never 404s on that, so an unpublished page can still be previewed.
- All 14 pages are `published` (the owner's decision): indexable, canonical/hreflang, in the sitemap through `useInfoPage()` and `buildCatalogSitemapUrls()`, and a page with questions has its `FAQPage` JSON-LD. A `draft` would be `noindex, follow`, with no canonical/hreflang and out of the sitemap. The sitemap does not check that Payload has the copy, and a page without copy answers 404, so publish the copy before the page is crawled.
- Switch `status` only for a page whose copy is published in Payload.
- The footer links are the owner's data in `footer-content` (`helpLinks`, `worldLinks`, `legalLinks`), not code. A link to a page without copy leads to a 404, so enter a link when its copy is published.

### Product JSON-LD

- `useProductJsonLd()` renders `buildProductJsonLd()` (`app/utils/structured-data.ts`) as `application/ld+json`: one `Offer` per variant priced in the page's region (`calculated_amount`, currency, availability from `getVariantAvailability()`, the same helper the add-to-cart button uses).
- Never add facts Medusa doesn't provide (brand, ratings, condition).
- `nuxt-schema-org` isn't used: Nuxt 4.6 ships Unhead 3, so the former compatibility concern is gone, and the hand-written Product/Offer JSON-LD keeps this narrow schema explicit without another module.

### Not indexed

- Cart, checkout, account, wishlist and order pages: `noindex` + disallowed in robots.txt.
- `/search`: `noindex, follow` (thin, endless `?q=` URLs), deliberately _not_ disallowed, so crawlers see the noindex.
- None of them call `useCountrySeoLinks()` or appear in the sitemap.

### `<html lang>`

- Set in `app/app.vue` from the i18n locale (`pl`/`en`), which the region middleware sets from the URL's country only: identical for every visitor, updated on client-side navigation.
- Not via `@nuxtjs/i18n`'s `useLocaleHead()`: it needs a `language` on every locale and logs a missing-`baseUrl` warning on every render with this `no_prefix` setup.

## Security headers

### Framing

`server/plugins/frame-ancestors.ts` sets `Content-Security-Policy: frame-ancestors 'self'` on every response, so no other site can embed the storefront, cart, checkout and account pages included (clickjacking).

- It restricts nothing else: `frame-ancestors` has no fallback to `default-src`, so scripts, images, Stripe and the InPost Geowidget are unaffected. Nothing in this repo frames the storefront.
- Stripe 3DS, BLIK and Przelewy24 work the other way round (their pages are framed by, or redirect back to, ours), which this policy doesn't limit.
- It is a default set on the `request` hook, not at write time, so it also covers API routes, errors, redirects and Nitro's static asset handler, and never touches `CDN-Cache-Control`, `Set-Cookie` or the status. On Vercel the static files in `.output/public` are served by the CDN without running the function, so they don't carry it; they aren't documents and can't be framed in a way that matters.
- A response that needs another policy replaces the header with `setResponseHeader(event, 'content-security-policy', ...)` and then owns the whole value, `frame-ancestors` included.
  - The draft preview (#53, `server/plugins/preview.ts`) does exactly that, listing `'self'`, the Payload origin and the Medusa admin origins from `NUXT_PAYLOAD_PREVIEW_FRAME_ANCESTORS`. Both are listed because the frames are nested and every ancestor is checked. It applies to preview responses only and only while the preview is configured.
  - Its plugin runs after this one (plugins load in file order), so it replaces the default rather than being kept out by it.
  - Don't append a second `Content-Security-Policy` to relax it: browsers enforce every policy, so the intersection with `'self'` would still block the frames.
  - A response that sets its own policy without `frame-ancestors` loses this default, so include it.
- Nitro's own error handler replaces the header with `script-src 'none'; frame-ancestors 'none'` (and `X-Frame-Options: DENY`) on JSON error responses, and adds `X-Frame-Options: DENY` to rendered error pages. That is stricter and fine.
- No `X-Frame-Options` from us: every current browser enforces `frame-ancestors` and ignores `X-Frame-Options` when it is present, so the old header would only help ancient browsers and would be one more header the preview has to override.
- Not configured in `routeRules.headers`: Nitro's Vercel preset compiles those into Vercel's routing config (applied by the platform, not by the function), and whether a header the function sets itself can still override them isn't verified, which the preview needs. The plugin is the same on every host and testable.

### nosniff, referrer, permissions, CSP (#90)

`server/plugins/security-headers.ts` sets `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, a `Permissions-Policy` and a `Content-Security-Policy-Report-Only` on the `request` hook, like frame-ancestors (same coverage, not on Vercel's static files), and only where the header isn't set yet.

- The values are data: `PERMISSIONS_POLICY` in `server/utils/security-headers.ts`, `CSP_DIRECTIVES` plus the runtime-config hosts in `buildContentSecurityPolicy()` (`server/utils/content-security-policy.ts`).
- A header must not depend on the request (cookie, nonce, user agent): CDN-cached pages are shared with every visitor together with their headers. Build environment-dependent values from the runtime config.
- **Stricter headers win.** Preview responses keep `no-referrer` and their frame-ancestors. Nitro's error handler puts `no-referrer` on errors, and the plugin skips Nuxt's `/__nuxt_error` render, whose headers Nuxt would copy over it. `tests/unit/server/security-headers.test.ts` checks this with the four plugins in file order and Nitro's real error handler.
- **Permissions-Policy**: camera, microphone, USB etc. off. `geolocation` only for `self` and the InPost map frame (`geowidget-app.inpost.pl`). `payment` and `publickey-credentials-get` are left at the default for Stripe's frames. Only features Chromium knows: an unknown name is a console error.
- **The CSP only reports, it blocks nothing**, and it is a header of its own: it never replaces the enforced `frame-ancestors` (which browsers ignore in report-only, like `upgrade-insecure-requests`). Not sent by `nuxt dev`.
- Reports go nowhere unless `NUXT_CSP_REPORT_URI` is set. Sentry's security endpoint works, but a report carries the page URL with its query (`?q=`, Przelewy24's client secret), which `beforeSend` doesn't scrub. `NUXT_CSP_IMG_SRC` adds extra image hosts. Both are optional, private, runtime.
- **Adding a source**: a new third-party script, frame, API host or image host needs a CSP source.
  - A fixed host goes into `CSP_DIRECTIVES` with a comment saying who needs it; an environment-dependent one into `buildContentSecurityPolicy()` from the runtime config (an image host can go into `NUXT_CSP_IMG_SRC`).
  - Then update `tests/unit/server/content-security-policy.test.ts` and run `tests/e2e/specs/security/csp.spec.ts` (`@medusa`), which fails on any `securitypolicyviolation`.
- App schemas import `z` from `~/utils/zod`, never `'zod'`: it sets `jitless` in the browser before the first schema exists, otherwise zod's `Function('')` probe is a violation on every page.
- **Before enforcing** (renaming the header to `Content-Security-Policy`, merged with frame-ancestors and the preview's override):
  - replace `'unsafe-inline'` in `script-src` with the sha256 hashes of Nuxt's two inline scripts (the same on every page of a deployment);
  - test the checkout with Stripe test keys (card + 3DS, BLIK, Przelewy24) and the InPost sandbox;
  - collect reports from production first.
- No HSTS from the app: Vercel sends it (`max-age=63072000; includeSubDomains; preload` on `*.vercel.app`, `max-age=63072000` on custom domains, per Vercel's "Encryption and TLS" docs).

## Verification

- Focus on the changed route and metric.
- Distinguish source-level reasoning from measured results.
- Avoid running a full Lighthouse audit for every small styling or copy edit.

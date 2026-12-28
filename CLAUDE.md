# CLAUDE.md

This file is the always-loaded index for Claude Code (claude.ai/code): what applies to every task, and where the rest lives. The detailed rules are in skills (`.claude/skills/<name>/SKILL.md`), which are loaded on demand. Read the skill of an area before you change it (table below). A rule is stated in full in one place only; here it is a one-line summary with a pointer.

## Project overview

A headless e-commerce storefront ("Fashion Store") built with Nuxt 4 (range in `package.json`, exact version in `pnpm-lock.yaml`) against a Medusa.js commerce backend. It is based on https://github.com/OlivierBelaud/nuxt-starter-medusa.

- Requires a supported Nuxt Node.js version (`^22.22.3 || ^24.15.0 || >=26.0.0`) and pnpm >= 9 (pinned to 11.5.0 by `packageManager`).
- Requires a running Medusa backend.

## When you touch X, read skill Y

The last column lists the section names this file used to have, so an old reference (`see "Draft preview" in CLAUDE.md`) can be found by searching.

| You change                                                                                                             | Read skill                                                         | Former CLAUDE.md section                                              |
| ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | --------------------------------------------------------------------- |
| A repository, service, data-fetching composable, `server/api` handler, a request or Medusa-response schema, wishlist   | `data-access-layers`                                               | Three-layer data access, Server API routes, Data-fetching conventions |
| A Medusa SDK call, cart or checkout, the customer session (`medusa_jwt`), the account's orders, the two Medusa clients | `medusa-storefront`                                                | The customer session                                                  |
| `captureError()`, Sentry, an error context, error privacy                                                              | `error-reporting`                                                  | Error reporting                                                       |
| A Payload fetcher, the `/api/cms` proxy, a CMS component, `app/types/cms.ts`                                           | `payload-cms-integration` (Payload's side: `payload-backend-todo`) | Payload CMS integration                                               |
| `/api/preview`, `?preview`, `usePreview()`, anything that could put a draft in a cache                                 | `draft-preview`                                                    | Draft preview                                                         |
| `routeRules`, `cdnCache`, SEO, sitemap, robots.txt, response headers, CSP, performance                                 | `frontend-performance-seo`                                         | `routeRules` / rendering, Security headers, SEO                       |
| Pages, components, routing, links, page meta, types, forms, `nuxt.config.ts` modules, dependency pins                  | `nuxt-vue-architecture`                                            | Region/country routing, Internal links, Directory layout, Key modules |
| Tests (Vitest, Playwright e2e)                                                                                         | `frontend-testing`                                                 | Test runner boundary                                                  |
| UI, styling from a design                                                                                              | `frontend-ui-implementation`                                       |                                                                       |
| Starting, planning or reviewing a task                                                                                 | `frontend-task-workflow`, `frontend-quality-review`                |                                                                       |
| Content or data the design needs that has no backend yet                                                               | `missing-cms-content`, `missing-medusa-api-data`                   |                                                                       |
| Running the storefront locally                                                                                         | `run-storefront`                                                   |                                                                       |

## Commands

```bash
pnpm install       # install deps (postinstall runs `nuxt prepare`)
pnpm dev           # start dev server
pnpm build         # production build
pnpm generate      # static generation
pnpm preview       # preview a production build
pnpm lint          # eslint .
pnpm lint:fix      # eslint . --fix
pnpm format        # prettier --write .
pnpm format:check  # prettier --check .
pnpm test          # vitest run --typecheck
pnpm test:e2e      # playwright test (builds the app)
```

- Vitest has two projects: `unit` (`tests/unit/`, jsdom, no Nuxt) and `nuxt` (`tests/nuxt/`, `@nuxt/test-utils`' Nuxt environment). `pnpm test` runs both.
- Tests never call Medusa, Payload or Stripe, and need no credentials or backend.
- Which project a test belongs in, how to run one file and what to mock: `frontend-testing`.
- The Playwright e2e suite (`tests/e2e/`, `playwright.config.ts`) is separate from both Vitest projects and from `pnpm test`.
- After `pnpm install` run `pnpm exec playwright install chromium` once to get the browser.
- CI has two workflows, `ci.yml` and `e2e.yml`; `docs/ci.md` describes them. `e2e.yml` is deliberately not a required check yet.

### Dependency advisories

`ci.yml` ends with a blocking `pnpm audit --prod --audit-level high` (#90).

- Fix a new advisory with `pnpm update --depth Infinity <package>` when its dependent's range allows the patched release.
- Otherwise fix it with a version bump or an `overrides` entry in `pnpm-workspace.yaml`.
- Accept one only after checking it can't be reached: put its GHSA id under `auditConfig.ignoreGhsas` in `pnpm-workspace.yaml` (pnpm 11 reads its settings there, not from `package.json`), with a YAML comment giving the reason.

## Environment

Copy `.env.template` to `.env` and set:

- `NUXT_PUBLIC_MEDUSA_BACKEND_URL`: Medusa backend base URL (default `http://localhost:9000`).
- `NUXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY`: Medusa store publishable API key.
- `NUXT_PUBLIC_STRIPE_KEY`: Stripe publishable key.
- `NUXT_PUBLIC_INPOST_GEOWIDGET_TOKEN`: InPost Geowidget token for the parcel locker picker in the delivery step.
- `NUXT_PUBLIC_PAYLOAD_URL`: Payload CMS base URL. All editorial content comes only from Payload, with no static fallback, so the sections that need it are not rendered while it is unset or unreachable (`payload-cms-integration`).
- `NUXT_PUBLIC_SITE_URL`: public origin of the storefront (e.g. `https://shop.example.com`), read by `nuxt-site-config` (installed by `@nuxtjs/sitemap`) for canonical/hreflang links, `sitemap.xml` and `robots.txt`. Optional: it falls back to the request origin, so set it in production to keep preview/alias hosts out of canonical URLs.

Optional groups, each described in its skill:

- `NUXT_PUBLIC_SENTRY_*`, `SENTRY_DSN`, and the build-time `SENTRY_ORG`/`SENTRY_PROJECT`/`SENTRY_AUTH_TOKEN`: `error-reporting`. The build-time ones live in Vercel/CI secrets, never as `NUXT_PUBLIC_*`.
- `NUXT_PAYLOAD_PREVIEW_*`: `draft-preview`. Private runtime config, never `NUXT_PUBLIC_*`; without the secret or the API key every `/api/preview` route answers 404.
- `NUXT_CSP_REPORT_URI`, `NUXT_CSP_IMG_SRC`: `frontend-performance-seo` ("Security headers").

Build time versus runtime:

- `nuxt.config.ts` reads several variables when the app is **built**, not when it starts, so changing them needs a new build: the `@nuxt/image` host allow-list (`NUXT_PUBLIC_PAYLOAD_URL` + `NUXT_PUBLIC_PAYLOAD_IMAGE_HOSTS`) and the Sentry release and source map settings.
- The `runtimeConfig.public.*` values (`medusa.backendUrl`/`publishableKey`, `stripeKey`, `payloadUrl`, Sentry DSN) are baked in as defaults and can still be overridden by the same variable at runtime.
- A `.env` file only fills variables that are undefined, so a variable set to an empty string in the environment wins over it. The e2e suite relies on that (`frontend-testing`).

## Git hooks (husky)

- `pre-commit` runs `pnpm lint` (`eslint .` on the whole project, not only staged files) and blocks the commit on failure.
  - That is all it does. `package.json` has a `lint-staged` config (`eslint --fix` + `prettier --write` on `*.{js,ts,vue}`, `prettier --write` on `*.{json,css,scss,md}`), but no hook calls it, so nothing formats or auto-fixes staged files.
  - Run `pnpm format:check` / `prettier --write <files>` yourself.
- `commit-msg` runs commitlint (`@commitlint/config-conventional` + `commitlint.config.js`).
  - Subjects use `type: description` with `type` restricted to `feat|fix|refactor|docs|style|test|build`, a non-empty subject, max 72 chars.
  - The hook prints commitlint's errors but does not block the commit (the script ends without `exit 1`, so it always exits 0). Check its output yourself.

## Rules that apply to every change

One line each; the full rule and its reasons are in the skill named.

- **Data access** (`data-access-layers`): Medusa Store API access flows repository -> service -> composable. Put the client call in a repository and logic in a service. Don't call `useMedusaClient()` or `$fetch` from a composable or component.
- **Server handlers** (`data-access-layers`): `server/api/**` does HTTP only. Input goes through `parseRequestInput()` with a zod schema from `app/types/`, then one repository or service call. External systems are touched only in `server/repository`.
- **Medusa answers** (`data-access-layers`): an answer the code relies on is validated in its repository with `parseMedusaResponse()`, never in a composable or component.
- **Imports** (`nuxt-vue-architecture`): use the root aliases `~/` (for `app/`, also from `tests/`) and `~~/` (project root), never a relative path. ESLint enforces it.
- **Country routing** (`nuxt-vue-architecture`): every page lives under `app/pages/[countryCode]/`, and the URL alone decides the country. Internal links go through `AppLink`/`AppLinkButton`, never a hand-built `/${country}/...`.
- **Errors** (`error-reporting`): report once, where the error comes from an external system, through `captureError()`. Composables and components only turn errors into UI state. Never put customer, cart, address or payment data in its context.
- **Editorial content** (`payload-cms-integration`): there is no static fallback. A section whose Payload global is `null` renders nothing.
- **Drafts** (`draft-preview`): the server never renders a draft and never stores one in a cache. Drafts are fetched only by the browser.
- **CDN cache** (`frontend-performance-seo`): a `cdnCache` page renders the same for every visitor, with no cookie reads or writes during SSR. Never opt in cart, checkout, account or order pages.
- **Customer session** (`medusa-storefront`): the customer's Medusa JWT lives only in the HttpOnly `medusa_jwt` cookie. Nothing in the browser reads it; every customer call goes through `server/api/customers/**`.
- **Changing a rule**: when you change a convention one of these documents states, update that document in the same branch.

## How to write rules here

- No paragraph or list item over about 120 words; one rule per bullet. `tests/unit/docs/claude-md.test.ts` checks this for this file.
- A rule pinned by a test names the test instead of describing the behaviour twice.
- History ("this froze data at build time") belongs in the pull request or issue that made the change, not in a rule. Keep the "because" only when it stops someone repeating the mistake.
- A new skill needs a `description` that says what it covers and when to use it, with the file, function and variable names a task would mention: that text is how it gets found.

## Directory layout

- `app/`: `pages` (all under `[countryCode]`), `components` (by domain), `composables`, `services`, `repository`, `utils`, `types`, `plugins`, `middleware`, `layouts`.
- `server/`: `api`, `repository`, `services`, `utils`, `plugins`, `routes`.
- `tests/`: `unit`, `nuxt`, `e2e`, `fixtures`.
- Also at the root: `i18n/` (locales), `docs/` (explanations for people), `.claude/skills/` (rules for agents), `sentry.client.config.ts` and `sentry.server.config.ts` (they must stay at the root).
- The full layout, what each folder holds and the module and dependency pins (Key modules): `nuxt-vue-architecture`.

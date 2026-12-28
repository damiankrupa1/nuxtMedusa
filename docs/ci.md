# CI workflows

How the two GitHub Actions workflows are set up and why. The rules for advisories (`pnpm audit`) are in `CLAUDE.md`, "Commands".

## `.github/workflows/ci.yml`

- Runs on pushes to `main` and on pull requests.
- Steps: `pnpm test`, `pnpm lint`, `pnpm format:check` and `pnpm build`.
- Ends with a blocking `pnpm audit --prod --audit-level high` (#90).

## `.github/workflows/e2e.yml`

- Starts a throwaway Medusa with the e2e seed (medusaDemo's `e2e-medusa` action, pinned to a commit) and runs `pnpm test:e2e` against it, `@medusa` specs included.
  - The action runs PostgreSQL and Redis in Docker, applies migrations and the deterministic e2e seed, and serves Medusa on `127.0.0.1:9100`.
  - Its `backend-url` and `publishable-key` outputs are passed as `E2E_MEDUSA_*`. The publishable key is new on every fresh database.
- Chromium runs on pull requests and `main`. Firefox and WebKit run through a manual `workflow_dispatch` with `all_browsers`.
- Runs on Node 22.
- Uploads the HTML report and the traces/screenshots for 7 days. On failure it also uploads the Medusa log.
- It is deliberately not a required check yet, so a slow or flaky browser run can't block a merge. Make it required in the branch protection rules once it is stable.
- `checkout/stripe-card.spec.ts` runs only here, with the repository secrets `E2E_STRIPE_KEY` (`pk_test_`, the storefront) and `E2E_STRIPE_SECRET_KEY` (`sk_test_`, the action's `stripe-secret-key`, which attaches `pp_stripe_stripe` to the seed's regions).

## Running the e2e suite locally

- Run `pnpm exec playwright install chromium` once after `pnpm install` to get the browser. CI installs it with `--with-deps`.
- To run the `@medusa` specs, start the same Medusa as described in medusaDemo's `docs/e2e.md` (Docker needed).
- The spec-writing rules and the e2e environment are in the `frontend-testing` skill.

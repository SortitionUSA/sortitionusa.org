# Testing

Three tiers, each with a different cost and a different job. `npm run ci` runs
lint, typecheck, unit, integration and build — the same set the PR workflow
runs. E2E is separate because it needs a browser.

| Tier        | Command                    | Runs in                        | Use for                                           |
| ----------- | -------------------------- | ------------------------------ | ------------------------------------------------- |
| Unit        | `npm run test:unit`        | plain Node, no bindings        | Pure functions: recurrence, .ics, rich text, RBAC |
| Integration | `npm run test:integration` | Workers pool, real migrated D1 | SQL, auth flows, route handlers, access control   |
| End-to-end  | `npm run test:e2e`         | built Worker + Chromium        | Whole journeys across real HTTP and real cookies  |

## Unit (`tests/unit/`)

Vitest, no Cloudflare anything. Everything here is a pure function, which is
why they're pure functions: occurrence expansion across DST and month-end
clamping, `.ics` generation, image magic-byte detection, the rich-text
allow-list, and the capability matrix.

If a change can be tested here, test it here.

## Integration (`tests/integration/`)

`@cloudflare/vitest-pool-workers` runs these _inside_ workerd with the real
bindings from `wrangler.jsonc`. `tests/integration/apply-migrations.ts` applies
`migrations/` to a fresh D1 before the suite, so the schema under test is the
schema that ships — a migration that doesn't apply cleanly fails here.

`ENABLE_DEV_TENANT_HEADER` is set for this project, so magic-link requests
capture their token instead of calling Resend.

This is where the security-relevant behaviour is pinned: magic-link issuance
and throttling, token expiry and single use, login CSRF (`login-csrf.spec.ts`),
the SSO handoff and its nonce, session host-scoping, RBAC, membership, and
media access control. When you fix a security bug, the regression test almost
certainly belongs here.

## End-to-end (`tests/e2e/`)

Playwright drives a real browser against a built Worker served by
`wrangler dev`. Install the browser once:

```bash
npx playwright install chromium
```

`playwright.config.ts` chains build → migrate → seed → serve into a single
`webServer` command, deliberately rather than using `globalSetup`: that hook's
ordering starts the web server first, which raced the database reset. Tests run
serially (`workers: 1`), since they share one database.

`tests/e2e/seed.sql` truncates and reseeds a fixed world: chapters `dc`
(public, open), `nyc` (members-only), `sf` (public, approval required), and
users `admin@example.com`, `global@example.com`, `coordinator@example.com`,
`member-nyc@example.com`.

Two helpers in `tests/e2e/helpers.ts` matter:

- `chapterContext(browser, slug)` — a browser context that sends
  `X-Dev-Chapter-Slug`, which is how tests reach different tenants without DNS.
- `confirmSignInIfPrompted(page)` — the first login in a fresh context hits the
  sign-in confirmation; later ones on the same context don't. Tests care about
  the end state, so the helper absorbs the difference.

`cookieHeader(context)` exists because `page.request` doesn't attach the
context's Secure cookies over the plain-HTTP local baseURL; API-style requests
that need a session build the header explicitly.

## What to test where

- A new pure helper → unit.
- Anything touching D1, cookies, capabilities, or an API route → integration.
- A user-visible flow that spans pages, or anything about real browser cookie
  behaviour → e2e, and keep it thin; the serial suite is the slowest thing in
  the loop.
- A security fix → integration, always, plus e2e if the browser is part of the
  story.

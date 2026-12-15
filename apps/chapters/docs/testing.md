# Testing

Three tiers, each with a different cost and a different job. `npm run ci` runs
lint, typecheck, unit, integration and build — the same set the PR workflow
runs. E2E is separate because it needs a browser.

| Tier        | Command                    | Runs in                        | Use for                                          |
| ----------- | -------------------------- | ------------------------------ | ------------------------------------------------ |
| Unit        | `npm run test:unit`        | plain Node, no bindings        | Pure functions: recurrence, .ics, RBAC, cookies  |
| Integration | `npm run test:integration` | Workers pool, real migrated D1 | SQL, auth flows, route handlers, access control  |
| End-to-end  | `npm run test:e2e`         | built Worker + Chromium        | Whole journeys across real HTTP and real cookies |

## Unit (`tests/unit/`)

Vitest, no Cloudflare anything: occurrence expansion across DST and month
ends, RRULE and `.ics` generation, image magic-byte detection, the capability
matrix, the exact attributes of every cookie, contrast of the palette and the
level badge. Some read the repository instead of running code — the brand-name
check over sources and docs, and `stale-render.spec.ts` over the
action-handling pages.

If a change can be tested here, test it here.

## Integration (`tests/integration/`)

`@cloudflare/vitest-pool-workers` runs these _inside_ workerd with the
bindings from `wrangler.jsonc`. `tests/integration/apply-migrations.ts` applies
`packages/database/migrations` to a fresh D1 before the suite, so the schema
under test is the schema that ships.

`ENABLE_TEST_HOOKS` is set for this project, so magic-link requests
capture their token instead of calling Resend, and the wiki is made an OpenID
Connect client, as in staging and production.

The pool's Worker is `tests/helpers/test-worker.ts`, not `src/worker.ts`: the
real entry hands requests to Astro's, which only loads inside an Astro build,
and the tests call routes' handlers directly anyway.

This is where the security-relevant behaviour is pinned: magic-link issuance
and throttling, token expiry and single use, login CSRF (`login-csrf.spec.ts`),
the SSO handoff and its nonce, the wiki's OpenID Connect sign-in
(`oidc.spec.ts`), session host-scoping, RBAC, membership, media access control,
and the app-wide security headers (`security-headers.spec.ts` — the wrapper in
`src/middleware.ts` runs here, so the header text needs no browser). When you
fix a security bug, the regression test belongs here.

## End-to-end (`tests/e2e/`)

Playwright drives Chromium against a built Worker served by `wrangler dev`,
with the main website served beside it. Install the browser once:

```bash
npx playwright install chromium
```

`playwright.config.ts` chains build → migrate → seed → serve into a single
`webServer` command rather than using `globalSetup`, whose ordering starts the
web server first and races the database reset. Tests run serially
(`workers: 1`), since they share one database. A failed test is retried once:
the website's server writes the same SQLite file from a second process, and a
write that lands during the other's fails with `SQLITE_BUSY`, a race no
deployment has.

`tests/e2e/seed.sql` truncates and reseeds a fixed world: chapters `dc`
(public, open), `nyc` (members-only, closed to sign-ups), `sf` (public,
approval required), and users `admin@example.com`, `global@example.com`,
`editor@example.com`, `member-nyc@example.com`.

### Every tenant has a real hostname

The suite serves `ROOT_DOMAIN=sortitionusa-test.localhost` and reaches tenants
at `http://dc.sortitionusa-test.localhost:8787`,
`http://accounts.sortitionusa-test.localhost:8787`, and so on, and the main
website at `http://sortitionusa-test.localhost:8789`. Chromium resolves
anything under `.localhost` to loopback itself, so this needs neither DNS nor
`/etc/hosts`.

Session cookies are host-only and the alignment hint carries a `Domain`, so a
single shared hostname would silently share both between tenants — and the
whole alignment flow is cross-host redirects, which can't happen on one host.

It is served as the dev servers' `sortitionusa.localhost` is, over http: a root
under `.localhost` gets http cross-host URLs (`crossHostScheme`, in
packages/accounts' `tenant/returnPath.ts`). Chromium counts `*.localhost` as a
secure origin, so it still enforces `Secure` and the `__Host-` / `__Secure-`
prefixes on every cookie, as a deployment's browser does. What the suite can't
see is a deployment's https: that a request reaching the Worker as `http://`
behind the assets binding still gets https URLs back — `tests/unit/alignment.spec.ts`
holds `crossHostScheme` to that. Nor does it see a host off the root domain
refused: the app serves anything under `.localhost` (`isServableHost`), so a
wrong `ROOT_DOMAIN` shows only as cookies and cross-host URLs on the wrong
domain, which the handoff tests catch. Its own root rather than the dev
servers', so a domain's cookies, which ignore the port, never pass between the
two.

Under `.localhost`, wrangler answers `/cdn-cgi/image/` too, so the suite sees
portraits' photos transformed as a deployment does.

### What the browser tier cannot tell you about cookies

Every tenant here shares one root domain, so a cookie scoped too widely — a
session that grew a `Domain`, a chapter stamp that stopped being host-only —
would still look like it worked: a leak between tenants reads as success.
`tests/unit/cookie-options.spec.ts` asserts the exact attributes of every
cookie the app issues (treat a change there as a change to cookie policy), and
the scoping assertions in `tests/integration/session-alignment.spec.ts` check
the attributes the real handlers ask for.

Helpers in `tests/e2e/helpers.ts`:

- `chapterContext(browser, slug)` — a browser context pinned to that tenant's
  origin via `baseURL`. Navigating to another tenant's absolute URL from the
  same context is how the cross-host flows get exercised.
- `originFor(slug)` / `GLOBAL_ORIGIN` / `WEBSITE_ORIGIN` — those origins, for
  absolute URLs.
- `confirmSignInIfPrompted(page)` — the first login in a fresh context hits the
  sign-in confirmation; later ones on the same context don't. Tests care about
  the end state, so the helper absorbs the difference.
- `fetchAsTenant(context, slug, url)` — for when a test needs the raw response
  rather than a rendered page. Playwright's request contexts run in Node, which
  may not resolve names under `.localhost` as the browser does, so these go to
  loopback with a `Host` header and carry the context's cookies by hand.

## What to test where

- A new pure helper → unit.
- Anything touching D1, cookies, capabilities, or an API route → integration.
- A user-visible flow that spans pages, or anything about real browser cookie
  behaviour → e2e, and keep it thin; the serial suite is the slowest thing in
  the loop.
- A security fix → integration, always, plus e2e if the browser is part of the
  story.

The question a browser test has to answer is _what does the browser do with
this_. A response header, a status code, a capability decision and the contents
of an option list are the same in Chromium as in workerd, so asserting them
there buys a slower copy of a test that belongs a tier down. If the assertion
would read identically against a `Response` object, it isn't an e2e test. What
earns the tier is what only a browser has — cookie prefixes and `Secure`,
`securitypolicyviolation` events, Tom Select and flatpickr, a context with
`javaScriptEnabled: false`, Astro's own router above the middleware, and any
journey that crosses hosts.

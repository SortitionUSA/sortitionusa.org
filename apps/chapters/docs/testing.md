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
`packages/database/migrations` to a fresh D1 before the suite, so the schema under test is the
schema that ships — a migration that doesn't apply cleanly fails here.

`ENABLE_DEV_TENANT_HEADER` is set for this project, so magic-link requests
capture their token instead of calling Resend, and the wiki is made an OpenID
Connect client, as staging's and production's is.

The pool's Worker is `tests/helpers/test-worker.ts`, not `src/worker.ts`:
the real entry hands requests to Astro's, which only loads inside an Astro
build, and the tests call routes' handlers directly anyway.

This is where the security-relevant behaviour is pinned: magic-link issuance
and throttling, token expiry and single use, login CSRF (`login-csrf.spec.ts`),
the SSO handoff and its nonce, the wiki's OpenID Connect sign-in
(`oidc.spec.ts`), session host-scoping, RBAC, membership, media
access control, and the app-wide security headers
(`security-headers.spec.ts` — the wrapper in `src/middleware.ts` runs here, so
the header text needs no browser). When you fix a security bug, the regression
test almost certainly belongs here.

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

Keep request bodies small. `wrangler dev` relays every request through a
proxy worker, and any network error there, such as the app answering an
upload it hasn't read, makes wrangler exit for good. Every test after that
fails with `ERR_CONNECTION_REFUSED`, starting with one page reading
`Network connection lost`. A test for an upload limit belongs in
`tests/integration/`, where no proxy stands in the way.

`tests/e2e/seed.sql` truncates and reseeds a fixed world: chapters `dc`
(public, open), `nyc` (members-only), `sf` (public, approval required), and
users `admin@example.com`, `global@example.com`, `coordinator@example.com`,
`member-nyc@example.com`.

### Every tenant has a real hostname, over https

The suite serves `ROOT_DOMAIN=sortitionusa.test` over https (wrangler's
self-signed certificate) and reaches tenants at
`https://dc.sortitionusa.test:8787`, `https://chapters.sortitionusa.test:8787`,
and so on. Chromium resolves them with `--host-resolver-rules` (see
`playwright.config.ts`), so this needs neither DNS nor `/etc/hosts`.

It costs a little setup and is worth it: session cookies are host-only and the
alignment hint carries a `Domain`, so a single shared hostname would silently
share both between tenants — and the whole alignment flow is cross-host
redirects, which can't happen at all on one host.

Two details follow from it:

- `.test` rather than `.localhost`, because browsers reject a `Domain`
  attribute on a single-label host, and that cookie is what alignment reads.
- https rather than http, because every cookie this app sets is `Secure` and
  carries a `__Host-` / `__Secure-` prefix, and browsers apply those rules only
  to cookies set from a secure origin. Serving http would mean the suite
  exercised a cookie policy no deployment uses. Contexts are created with
  `ignoreHTTPSErrors` — including the ones tests build by hand, which don't
  inherit `use` from the config — and Chromium still treats the origin as
  secure for cookie purposes.

That last point earns its keep: the prefixes are browser-enforced, so the suite
catches attribute mistakes the way production would. It has already caught two
— a logout whose `delete` omitted `Secure` and was therefore ignored, leaving
the session cookie in place, and a test fixture injecting a `__Secure-` cookie
without one.

### What the browser tier cannot tell you about cookies

Two things about cookies are invisible to a suite that runs one scheme on one
root domain, so neither is left to e2e:

- **The attribute set a deployment sends.** `Secure` can't be exercised over
  http at all. `tests/unit/cookie-options.spec.ts` asserts the exact attributes
  of every cookie the app issues, in both modes; treat a change there as a
  change to production cookie policy.
- **Scope.** A session that grew a `Domain`, or a chapter stamp that stopped
  being host-only, would still look like it worked here — every tenant shares
  one root domain, so a leak between them reads as success. The scoping
  assertions in `tests/integration/session-alignment.spec.ts` check the
  attributes the real handlers ask for.

Same-site semantics _are_ faithful, at least: the harness is uniformly http and
production uniformly https, and "site" is the registrable domain plus the
scheme, so subdomains are same-site in both. That equivalence only holds while
no redirect mixes schemes, which is why cross-host URLs pin the scheme rather
than reading it off the request (`crossHostScheme`).

Helpers in `tests/e2e/helpers.ts`:

- `chapterContext(browser, slug)` — a browser context pinned to that tenant's
  origin via `baseURL`. Navigating to another tenant's absolute URL from the
  same context is how the cross-host flows get exercised.
- `originFor(slug)` / `GLOBAL_ORIGIN` — those origins, for absolute URLs.
- `confirmSignInIfPrompted(page)` — the first login in a fresh context hits the
  sign-in confirmation; later ones on the same context don't. Tests care about
  the end state, so the helper absorbs the difference.
- `fetchAsTenant(context, slug, url)` — for the cases a test needs the raw
  response rather than a rendered page. Playwright's request contexts run in
  Node, which has no equivalent of the browser's resolver rules, so these go to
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
of an option list are all the same in Chromium as they are in workerd, so
asserting them there buys a slower copy of a test that belongs a tier down —
which is a real cost, because the suite is serial. The rule that sorts the
close cases: if the assertion would read identically against a `Response`
object, it isn't an e2e test. What does earn the tier is the part only a
browser has — cookie prefixes and `Secure`, `securitypolicyviolation` events,
Tom Select and flatpickr, a context with `javaScriptEnabled: false`, Astro's
own router above the middleware, and any journey that crosses hosts.

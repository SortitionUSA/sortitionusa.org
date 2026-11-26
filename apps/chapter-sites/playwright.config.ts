import { defineConfig } from "@playwright/test";

// The sandbox this runs in points every process at an HTTP proxy, which would
// try to resolve the test hostnames for real (and be refused). They only ever
// mean loopback, so keep them off it — this has to happen before the browser
// process inherits the environment.
const noProxy = [process.env.NO_PROXY, "*.sortitionusa.test"].filter(Boolean).join(",");
process.env.NO_PROXY = noProxy;
process.env.no_proxy = noProxy;

// Migrations + seed are chained directly into the webServer command (rather
// than Playwright's `globalSetup` hook) so they're guaranteed to finish
// before `wrangler dev` starts listening — `globalSetup`'s task ordering
// runs webServer startup first, which raced the DB reset here.
const SETUP_AND_SERVE = [
  "npm run build",
  "npx wrangler d1 migrations apply DB --local",
  "npx wrangler d1 execute DB --local --file=./tests/e2e/seed.sql",
  // Every tenant gets a real hostname (dc.sortitionusa.test:8787,
  // chapters.sortitionusa.test:8787), resolved to loopback by Chromium's
  // --host-resolver-rules below rather than DNS or /etc/hosts. That matters
  // more than it looks: session cookies are host-only and the alignment hint
  // carries `Domain`, so on one shared hostname the suite would silently share
  // both between tenants and couldn't exercise the cross-host flow at all.
  //
  // `.test` rather than `.localhost` because browsers refuse a `Domain`
  // attribute on a single-label host, which is exactly the cookie alignment
  // depends on.
  // https, with wrangler's self-signed certificate: cookie prefixes and
  // `Secure` are only honoured for cookies set from a secure origin, and this
  // app sets both unconditionally. Chromium accepts the certificate because
  // the contexts below ignore https errors, and still treats the origin as
  // secure for cookie purposes.
  "npx wrangler dev --port 8787 --local --local-protocol https --var ENABLE_DEV_TENANT_HEADER:true --var ROOT_DOMAIN:sortitionusa.test",
].join(" && ");

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: "list",
  // Each test picks its tenant with chapterContext(), which sets a per-context
  // baseURL — see tests/e2e/helpers.ts.
  use: {
    ignoreHTTPSErrors: true,
    launchOptions: {
      args: [
        "--host-resolver-rules=MAP *.sortitionusa.test 127.0.0.1",
        // Any ambient proxy would try to resolve these names for real.
        "--no-proxy-server",
        // `ignoreHTTPSErrors` is a per-context override, applied over CDP once
        // a context exists; Chromium's own speculative connections (preconnect,
        // socket warm-up) predate it, reject wrangler's self-signed
        // certificate, and each abort makes workerd log an "error accepting tls
        // connection" stack. The requests themselves are retried and succeed,
        // so the only casualty is hundreds of lines of CI noise — this silences
        // it at the source. The per-context `ignoreHTTPSErrors` stays: it's
        // what the fixtures and helpers document, and this flag is browser-wide
        // housekeeping, not a substitute.
        "--ignore-certificate-errors",
        // Local Network Access refuses a public page reaching a loopback
        // address. Every tenant here is loopback, and the one "public" page is
        // the stand-in for the organization's site that frames the chapters
        // embed (tests/e2e/chapters-embed.spec.ts), served by the test itself.
        // In production both ends are public, so the check has nothing to say
        // about the thing under test — only about the test's topology.
        "--disable-features=LocalNetworkAccessChecks",
      ],
    },
  },
  webServer: {
    command: SETUP_AND_SERVE,
    // `localhost`, not `127.0.0.1`: Playwright treats a readiness probe as
    // "not up yet" until the URL answers with a status below 404, and the
    // middleware's host guard flatly 404s any hostname it doesn't serve. The
    // bare loopback IP is one of those — isServableHost() carves out
    // `localhost` and deliberately not `127.0.0.1`, which has no label to name
    // a tenant with — so probing it never succeeds and the suite dies waiting
    // for a server that is already listening. `localhost` resolves to the
    // tenant-unavailable page, a 200, which is all the probe needs.
    url: "https://localhost:8787",
    ignoreHTTPSErrors: true,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});

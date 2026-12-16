import { defineConfig } from "@playwright/test";
import { PORT, ROOT_DOMAIN, WEBSITE_ORIGIN, WEBSITE_PORT, originFor } from "./tests/e2e/helpers";

// The sandbox this runs in points every process at an HTTP proxy, which can't
// reach this machine's servers. The test hostnames only ever mean loopback, so
// keep them off it — this has to happen before the browser process inherits
// the environment.
const noProxy = [process.env.NO_PROXY, ROOT_DOMAIN, `*.${ROOT_DOMAIN}`].filter(Boolean).join(",");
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
  // Every tenant gets a real hostname under ROOT_DOMAIN, over http as the dev
  // servers are: docs/testing.md, "Every tenant has a real hostname", says why.
  //
  // The main website, which /join and the global admin are part of, is the second server below.
  `npx wrangler dev --port ${PORT} --local --var ENABLE_TEST_HOOKS:true --var ROOT_DOMAIN:${ROOT_DOMAIN} --var WEBSITE_ORIGIN:${WEBSITE_ORIGIN}`,
].join(" && ");

// The main website on the bare test domain, as it is on the real one, so the handoff's nonce
// cookie (Domain=ROOT_DOMAIN) reaches it and its host-only session stays its own. It reads
// and writes the same local database as chapters' Worker: the same binding, persisted to the same
// place. Its build reads its own copy, for the pages it builds ahead, and is told where the
// chapters are as its Worker is, since its pages link to them and its header asks the accounts
// host who is signed in. The build's adapter copies wrangler.jsonc's vars over the environment
// before Astro inlines them, unless CLOUDFLARE_INCLUDE_PROCESS_ENV lets the environment win.
const TEST_CHAPTER_ORIGIN = originFor("{slug}");
const WEBSITE_SETUP_AND_SERVE = [
  "npm run db:migrate:local",
  `CLOUDFLARE_INCLUDE_PROCESS_ENV=true CHAPTER_ORIGIN=${TEST_CHAPTER_ORIGIN} npm run build`,
  `npx wrangler dev --port ${WEBSITE_PORT} --local --persist-to ../chapters/.wrangler/state --var ENABLE_TEST_HOOKS:true --var ROOT_DOMAIN:${ROOT_DOMAIN} --var CHAPTER_ORIGIN:${TEST_CHAPTER_ORIGIN}`,
].join(" && ");

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  // Once, for one race this setup has and no deployment does: chapters' and the
  // website's `wrangler dev` are two processes writing one SQLite file, and
  // workerd sets no busy timeout, so a write that lands during the other's
  // answers SQLITE_BUSY. Deployed, both Workers write through one D1.
  retries: 1,
  reporter: "list",
  // Each test picks its tenant with chapterContext(), which sets a per-context
  // baseURL — see tests/e2e/helpers.ts.
  use: {
    launchOptions: {
      // Any ambient proxy would try to resolve these names for real.
      args: ["--no-proxy-server"],
    },
  },
  webServer: [
    {
      command: SETUP_AND_SERVE,
      // `localhost`, not `127.0.0.1`: Playwright treats a readiness probe as
      // "not up yet" until the URL answers with a status below 404, and the
      // middleware's host guard flatly 404s any hostname it doesn't serve. The
      // bare loopback IP is one of those — isServableHost() carves out
      // `localhost` and deliberately not `127.0.0.1`, which has no label to name
      // a tenant with — so probing it never succeeds and the suite dies waiting
      // for a server that is already listening. `localhost` resolves to the
      // tenant-unavailable page, a 200, which is all the probe needs.
      url: `http://localhost:${PORT}`,
      reuseExistingServer: false,
      timeout: 180_000,
    },
    {
      command: WEBSITE_SETUP_AND_SERVE,
      cwd: "../website",
      url: `http://localhost:${WEBSITE_PORT}/`,
      reuseExistingServer: false,
      timeout: 180_000,
    },
  ],
});

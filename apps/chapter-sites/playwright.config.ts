import { defineConfig } from "@playwright/test";

// Migrations + seed are chained directly into the webServer command (rather
// than Playwright's `globalSetup` hook) so they're guaranteed to finish
// before `wrangler dev` starts listening — `globalSetup`'s task ordering
// runs webServer startup first, which raced the DB reset here.
const SETUP_AND_SERVE = [
  "npm run build",
  "npx wrangler d1 migrations apply DB --local",
  "npx wrangler d1 execute DB --local --file=./tests/e2e/seed.sql",
  "npx wrangler dev --port 8787 --local --var ENABLE_DEV_TENANT_HEADER:true",
].join(" && ");

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:8787",
  },
  webServer: {
    command: SETUP_AND_SERVE,
    url: "http://127.0.0.1:8787",
    reuseExistingServer: false,
    timeout: 180_000,
  },
});

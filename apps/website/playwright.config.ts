import { defineConfig } from "@playwright/test";

const PORT = 8788;

export default defineConfig({
  testDir: "./tests/e2e",
  reporter: "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
  },
  webServer: {
    // The built site, served by the same Worker config a preview uploads, so
    // the suite sees what the asset handling makes of dist/ rather than what
    // the dev server does.
    command: `npm run db:migrate:local && npm run media:seed:local && npm run build && npx wrangler dev --port ${PORT} --local --persist-to ../../packages/database/.wrangler/state`,
    url: `http://localhost:${PORT}`,
    timeout: 180_000,
    reuseExistingServer: !process.env.CI,
  },
});

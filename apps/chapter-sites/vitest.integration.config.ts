import { defineConfig } from "vitest/config";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-pool-workers";

const MIGRATIONS_PATH = "./migrations";

export default defineConfig({
  plugins: [
    cloudflareTest(async () => ({
      wrangler: { configPath: "./wrangler.jsonc" },
      miniflare: {
        bindings: {
          // cloudflare:test's applyD1Migrations() needs the parsed migrations
          // up front; readD1Migrations() only runs in Node, so we resolve it
          // here (config/Node context) and hand it to the worker as a plain
          // JSON binding instead of relying on the old automatic
          // TEST_MIGRATIONS injection.
          TEST_MIGRATIONS: await readD1Migrations(MIGRATIONS_PATH),
          // Lets requestMagicLink()'s debugCapture path (see
          // src/pages/api/auth/magic-link.ts) skip real email sending here.
          ENABLE_DEV_TENANT_HEADER: "true",
        },
      },
    })),
  ],
  test: {
    name: "integration",
    include: ["tests/integration/**/*.spec.ts"],
    setupFiles: ["./tests/integration/apply-migrations.ts"],
  },
});

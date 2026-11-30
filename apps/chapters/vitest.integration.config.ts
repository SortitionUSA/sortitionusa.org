import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-pool-workers";

const MIGRATIONS_PATH = "../../packages/database/migrations";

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
  resolve: {
    alias: {
      "@sortitionusa/astro": fileURLToPath(new URL("../../packages/astro/src", import.meta.url)),
      // src/middleware.ts imports this virtual module, which only exists
      // inside an Astro build — without the stub, any test that loads the
      // middleware dies at import time. See the stub for why replacing it is
      // lossless.
      "astro:middleware": fileURLToPath(new URL("./tests/helpers/astro-middleware.ts", import.meta.url)),
    },
  },
  test: {
    name: "integration",
    include: ["tests/integration/**/*.spec.ts"],
    setupFiles: ["./tests/integration/apply-migrations.ts"],
  },
});

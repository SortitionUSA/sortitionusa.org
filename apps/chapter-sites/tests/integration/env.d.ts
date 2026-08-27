/// <reference types="@cloudflare/vitest-pool-workers/types" />

// Injected at test runtime by @cloudflare/vitest-pool-workers because our D1
// binding declares a `migrations_dir` in wrangler.jsonc — not part of the
// real deployed Env, only used by tests/integration/apply-migrations.ts.
declare namespace Cloudflare {
  interface Env {
    TEST_MIGRATIONS: import("cloudflare:test").D1Migration[];
  }
}

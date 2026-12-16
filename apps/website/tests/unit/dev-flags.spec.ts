import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * ENABLE_TEST_HOOKS turns on this site's test-only hooks: /join skips Turnstile, and every
 * sign-in link it mails is written to the database, for chapters' e2e suite to read back. It is
 * passed with `--var` when that suite launches `wrangler dev` (apps/chapters' playwright.config.ts),
 * and a deployed environment must never define it. As apps/chapters' tests/unit/dev-flags.spec.ts
 * checks of chapters.
 */
describe("the dev-only flag can't reach a deployed environment", () => {
  it("appears nowhere in wrangler.jsonc", () => {
    const config = readFileSync(new URL("../../wrangler.jsonc", import.meta.url), "utf8");
    expect(config).not.toContain("ENABLE_TEST_HOOKS");
  });
});

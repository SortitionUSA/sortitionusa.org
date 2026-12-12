import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * ENABLE_TEST_HOOKS turns on the test-only hooks, among them the magic-link
 * token endpoint, which hands out live login tokens to anyone who asks. It is
 * passed with `--var` when launching `wrangler dev`, and a deployed
 * environment must never define it.
 */
describe("the dev-only flag can't reach a deployed environment", () => {
  it("appears nowhere in wrangler.jsonc", () => {
    const config = readFileSync(new URL("../../wrangler.jsonc", import.meta.url), "utf8");
    expect(config).not.toContain("ENABLE_TEST_HOOKS");
  });
});

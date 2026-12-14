import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import { defines } from "./build-vars.mjs";

export default defineConfig({
  // The local environment's, which the tests expect of a chapter's site.
  define: defines(),
  resolve: {
    alias: {
      "@sortitionusa/astro": fileURLToPath(new URL("../../packages/astro/src", import.meta.url)),
      "@sortitionusa/accounts": fileURLToPath(new URL("../../packages/accounts/src", import.meta.url)),
    },
  },
  test: {
    include: ["tests/unit/**/*.spec.ts"],
  },
});

import { defineConfig } from "vitest/config";
import { defines } from "./build-vars.mjs";

export default defineConfig({
  // The local environment's, which the tests expect of a chapter's site.
  define: defines(),
  test: {
    include: ["tests/unit/**/*.spec.ts"],
  },
});

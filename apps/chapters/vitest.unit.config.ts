import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@sortitionusa/astro": fileURLToPath(new URL("../../packages/astro/src", import.meta.url)),
      "@sortitionusa/accounts": fileURLToPath(new URL("../../packages/accounts/src", import.meta.url)),
    },
  },
  test: {
    name: "unit",
    include: ["tests/unit/**/*.spec.ts"],
  },
});

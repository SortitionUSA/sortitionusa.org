import js from "@eslint/js";
import tseslint from "typescript-eslint";
import astroPlugin from "eslint-plugin-astro";
import * as astroParser from "astro-eslint-parser";
import eslintConfigPrettier from "eslint-config-prettier";
import { PRIMITIVES } from "../../packages/astro/eslint/primitives.js";

export default tseslint.config(
  {
    ignores: [
      "dist/**",
      ".astro/**",
      ".wrangler/**",
      "node_modules/**",
      "playwright-report/**",
      "test-results/**",
      "worker-configuration.d.ts",
      // DWP's map renderer, copied in by scripts/fetch-dwp-map.mjs.
      "public/assemblies/map/dwp-map-{embed,host,feed,layout,runtime}.*",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...astroPlugin.configs.recommended,
  {
    files: ["**/*.astro"],
    languageOptions: {
      parser: astroParser,
      parserOptions: {
        parser: tseslint.parser,
        extraFileExtensions: [".astro"],
      },
    },
  },
  {
    rules: {
      "@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_" }],
    },
  },
  {
    // Scripts run with node directly. `no-undef` is off for TypeScript but
    // not for plain .mjs, so Node's globals are named here.
    files: ["scripts/**/*.mjs"],
    languageOptions: {
      globals: {
        Buffer: "readonly",
        URL: "readonly",
        console: "readonly",
        fetch: "readonly",
        process: "readonly",
      },
    },
  },
  {
    // Every action needs its check: the wrappers in ./_shared take the capability, or hand over
    // the signed-in user, as a required argument, and raw defineAction is the way around them.
    files: ["src/actions/**/*.ts"],
    ignores: ["src/actions/_shared.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "astro:actions",
              importNames: ["defineAction"],
              message:
                "Use defineGlobalAction or defineUserAction from ./_shared — they make the check unskippable.",
            },
          ],
        },
      ],
    },
  },
  {
    // Raw elements go through packages/astro's components (packages/astro/eslint/primitives.js).
    // The donation form is the exception: it is copied into a Squarespace code block, where
    // none of the components exist (DonateForm.astro says how it's built to move).
    files: ["**/*.astro"],
    ignores: ["src/components/DonateForm.astro"],
    rules: { "no-restricted-syntax": ["error", ...PRIMITIVES] },
  },
  eslintConfigPrettier,
);

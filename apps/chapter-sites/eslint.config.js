import js from "@eslint/js";
import tseslint from "typescript-eslint";
import astroPlugin from "eslint-plugin-astro";
import * as astroParser from "astro-eslint-parser";
import eslintConfigPrettier from "eslint-config-prettier";

export default tseslint.config(
  {
    ignores: [
      "dist/**",
      ".astro/**",
      ".wrangler/**",
      "node_modules/**",
      "worker-configuration.d.ts",
      "playwright-report/**",
      "test-results/**",
      // Scratch space for reference material — e.g. a saved copy of a page
      // whose styling we're matching. Third-party bundles, not our code.
      "temp/**",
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
    // Every action is a mutation, and every mutation needs a capability check.
    // defineChapterAction/defineGlobalAction take the capability as a required
    // argument, so an unguarded action can't be written; raw defineAction is
    // the only way back to one, and it stays available solely to _shared.ts,
    // which is what builds the wrappers.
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
                "Use defineChapterAction or defineGlobalAction from ./_shared — they make the capability check unskippable.",
            },
          ],
        },
      ],
      // The other way back to an unchecked write. A ChangeSet holds both the
      // fields to write and the capabilities writing them needs;
      // defineChapterUpdateAction is what pairs them, checking every one
      // before the handler runs and handing the update in as an argument.
      // Reading the set open in an action is helping yourself to the values
      // without the check that clears them.
      "no-restricted-properties": [
        "error",
        {
          property: "pending",
          message:
            "Declare the fields with defineChapterUpdateAction's `changes` — it checks each capability before your handler runs, then hands you the authorized update.",
        },
      ],
    },
  },
  eslintConfigPrettier,
);

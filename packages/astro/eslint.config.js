import js from "@eslint/js";
import tseslint from "typescript-eslint";
import astroPlugin from "eslint-plugin-astro";
import * as astroParser from "astro-eslint-parser";
import eslintConfigPrettier from "eslint-config-prettier";
import { PRIMITIVES } from "./eslint/primitives.js";

export default tseslint.config(
  { ignores: [".astro/**", "node_modules/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...astroPlugin.configs.recommended,
  {
    files: ["**/*.astro"],
    languageOptions: {
      parser: astroParser,
      parserOptions: { parser: tseslint.parser, extraFileExtensions: [".astro"] },
    },
  },
  {
    // Classic scripts a page loads as files, outside any bundle.
    files: ["src/**/*.js"],
    languageOptions: {
      sourceType: "script",
      globals: {
        document: "readonly",
        localStorage: "readonly",
        location: "readonly",
        URLSearchParams: "readonly",
      },
    },
  },
  {
    // A preview's Worker entry (preview/entry), plain ESM because it is copied into a built bundle
    // rather than compiled with it — see preview/wrap-entry.mjs — so the Workers globals it uses
    // are named here.
    files: ["preview/entry/**/*.mjs"],
    languageOptions: {
      globals: {
        crypto: "readonly",
        Headers: "readonly",
        Request: "readonly",
        Response: "readonly",
        TextEncoder: "readonly",
        URL: "readonly",
      },
    },
  },
  {
    // The scripts the preview workflows run with node.
    files: ["preview/*.mjs"],
    languageOptions: {
      globals: { console: "readonly", process: "readonly", URL: "readonly", fetch: "readonly" },
    },
  },
  {
    // The components that render each element are where it is spelled out; everything else
    // here goes through them, as a site does.
    files: ["**/*.astro"],
    ignores: [
      "src/components/Button.astro",
      "src/components/Combobox.astro",
      "src/components/Field.astro",
      "src/components/Figure.astro",
      "src/components/Heading.astro",
      "src/components/Link.astro",
      "src/components/NavMenu.astro",
      "src/components/Table.astro",
      "src/components/TextArea.astro",
      "src/components/TextInput.astro",
      "src/skins/SkinTester.astro",
    ],
    rules: { "no-restricted-syntax": ["error", ...PRIMITIVES] },
  },
  eslintConfigPrettier,
);

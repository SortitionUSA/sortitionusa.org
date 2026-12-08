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

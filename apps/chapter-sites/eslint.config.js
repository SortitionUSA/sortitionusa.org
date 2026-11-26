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
    // Build-time scripts run in Node, not in the Worker. `no-undef` is off for
    // TypeScript (typescript-eslint disables it, since the compiler already
    // answers that question), so plain .mjs under scripts/ is the only place
    // that needs the runtime's globals named. Named one by one rather than
    // pulled from the `globals` package, which is only here transitively.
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
    // The preview entry is plain ESM rather than TypeScript because it is
    // copied into a built bundle rather than compiled with it — see
    // scripts/build-preview-entry.mjs — so the Workers globals it uses have to
    // be named here, the same way scripts/ names Node's above.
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
  {
    // The visual primitives in src/theme/components are the only place these
    // elements are spelled out, so the accent, the type scale and the spacing
    // all come from one file — and a chapter repointing its accent moves every
    // control with it. A raw element renders as browser chrome beside them, and
    // nothing about that fails until someone looks at the page.
    //
    // The exemptions are the components that render the element in question —
    // Field.astro is the one <label for>, Link.astro the one anchor — and
    // ChapterMap.astro, whose anchors wrap SVG shapes: they carry their own
    // focus and fill treatment and are not text links. The confirmation page in
    // src/lib/auth/accountSwitch.ts is outside it too, for a different reason —
    // it is built as a string under a CSP that loads no stylesheet, so it
    // restates the styling from the same tokens.
    files: ["**/*.astro"],
    ignores: [
      "src/theme/components/Field.astro",
      "src/theme/components/Link.astro",
      "src/theme/components/NavMenu.astro",
      "src/theme/components/Combobox.astro",
      "src/theme/components/DateField.astro",
      "src/theme/components/TextInput.astro",
      "src/theme/components/TextArea.astro",
      "src/theme/components/ChapterMap.astro",
    ],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: 'JSXOpeningElement > JSXIdentifier[name="button"]',
          message: "Use <Button> from src/theme/components/Button.astro rather than a raw <button>.",
        },
        {
          selector: "JSXOpeningElement > JSXIdentifier[name=/^h[1-6]$/]",
          message:
            "Use <Heading level={n}> from src/theme/components/Heading.astro rather than a raw heading.",
        },
        {
          selector: 'JSXOpeningElement > JSXIdentifier[name="a"]',
          message: "Use <Link> from src/theme/components/Link.astro rather than a raw <a>.",
        },
        {
          selector: 'JSXOpeningElement > JSXIdentifier[name="nav"]',
          message: "Use <NavMenu> from src/theme/components/NavMenu.astro rather than a raw <nav>.",
        },
        {
          selector: 'JSXOpeningElement > JSXIdentifier[name="select"]',
          message: "Use <Combobox> from src/theme/components/Combobox.astro rather than a raw <select>.",
        },
        {
          selector:
            'JSXOpeningElement[name.name="input"] > JSXAttribute[name.name="type"][value.value=/^(date|time)$/]',
          message:
            "Use <DateField> from src/theme/components/DateField.astro rather than a raw date or time input.",
        },
        {
          // Everything a person types into, which is every input except the
          // ones that wear none of the control skin: a checkbox, a radio, a
          // file picker, a hidden field, and the two types <DateField> owns.
          // An input with no type at all is a text input, and is caught here.
          selector:
            'JSXOpeningElement[name.name="input"]:not(:has(JSXAttribute[name.name="type"][value.value=/^(hidden|checkbox|radio|file|date|time|submit|button|reset|image)$/]))',
          message: "Use <TextInput> from src/theme/components/TextInput.astro rather than a raw text input.",
        },
        {
          selector: 'JSXOpeningElement > JSXIdentifier[name="textarea"]',
          message: "Use <TextArea> from src/theme/components/TextArea.astro rather than a raw <textarea>.",
        },
        {
          // A label and the control it names are a pair, and how far apart
          // they sit is one decision rather than each form's own. `for` is
          // what names the shape: a checkbox or radio wraps its own input
          // instead, wears none of the control skin, and is not what <Field>
          // is for.
          selector: 'JSXOpeningElement[name.name="label"] > JSXAttribute[name.name="for"]',
          message: "Use <Field> from src/theme/components/Field.astro rather than a <label for> of your own.",
        },
      ],
    },
  },
  eslintConfigPrettier,
);

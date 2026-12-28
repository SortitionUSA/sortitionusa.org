# Astro

The Astro source every site shares, imported as-is: no build of its own. A
project compiles it as part of its own build, the way it compiles its own
`src/`.

| Path                         | What it is                                                                                                                                                                                                                          |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/components/`            | The building blocks: buttons, links, headings, text, figures, portraits, grids, tables, cards, dialogs, dropdowns, nav, the account menu, fields                                                                                    |
| `src/layouts/Document.astro` | The HTML document every page is: the skin's stylesheet, the base styles, the sandbox bar                                                                                                                                            |
| `src/layouts/website/`       | The website style: a page with dark header and footer bands                                                                                                                                                                         |
| `src/skins/`                 | Rendering a skin ([packages/skins](../skins/)) into its stylesheet, logos and literals; the skin's head and logo, and choosing one                                                                                                  |
| `src/organization/`          | The organization's accounts elsewhere and its Squarespace site, which every footer links to; what every footer says; the website's menu, and its header and footer bands as strings, which the wiki and the Squarespace pages share |
| `src/email/`                 | Sending an email through Resend (`send.ts`), and the layout every email is drawn in (`layout.ts`)                                                                                                                                   |
| `src/richtext/`              | Formatted text, by one ProseMirror schema (`schema.ts`): reading and storing it, rendering it, and the editor behind `RichTextArea`                                                                                                 |
| `src/links.ts`               | Our own sites' domains, and whether a link leaves them                                                                                                                                                                              |
| `src/html.ts`                | Escaping a value for HTML built as a string                                                                                                                                                                                         |
| `src/dots/`                  | The Lotty Dots every site draws, on its error pages, in the classes the website's [dots README](../../apps/website/src/assets/dots/README.md) describes                                                                             |
| `src/styles/lotty-dot.css`   | How every Lotty Dot is colored from the skin                                                                                                                                                                                        |
| `src/styles/base.css`        | What every element looks like on every site                                                                                                                                                                                         |
| `eslint/primitives.js`       | The raw elements a project writes only through the components, for its ESLint config                                                                                                                                                |
| `preview/`                   | A branch preview on the previews zone: the branch's alias (`alias.mjs`), deleting what a closed branch left (`cleanup.mjs`), and the Worker entry a preview's build is wrapped in (`wrap-entry.mjs`, `entry/`)                      |

The [design system](../../docs/design-system.md) says how all of it is used.
`preview/` is the exception, used by the preview workflows rather than imported:
apps/chapters' [preview/README.md](../../apps/chapters/preview/README.md) says
how previews work, and its tests cover these files.

## Using it from a project

A project imports from `@sortitionusa/astro/…`, a path alias onto `src/` set in
both its `tsconfig.json` (`compilerOptions.paths`) and, for its tests, its
Vitest config (`resolve.alias`). Its Astro config dedupes `astro`,
`@floating-ui/dom`, which every page's tooltip loads, `tom-select` if it uses
`Combobox`, `prosemirror-model` if it uses `RichText`, and the other `prosemirror-*`
packages if it uses `RichTextArea` (the project lists them as dependencies of its own), so the project's copies are the
ones that run. It also lists this package
in `vite.server.fs.allow` beside the project itself, or Vite's dev server
refuses the package's files to any page rendered on request. A project serving skins
adds two prerendered routes, `src/pages/skins/[skin]/skin.css.ts` and
`[file].ts`, from `skinCssPaths()` and `logoPaths()`.

## Checking it

```sh
npm ci
npm run ci   # eslint, prettier, astro check
```

`astro-pull-request.yml` runs the same on every pull request that touches it.
What a project makes of it is that project's own check, so a change here also
runs the `ci` and e2e of every project importing it
([docs/dev-workflow.md](../../docs/dev-workflow.md)).

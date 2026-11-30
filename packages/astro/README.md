# Astro

The Astro source every site shares, imported as-is: no build of its own. A
project compiles it as part of its own build, the way it compiles its own
`src/`.

| Path                                           | What it is                                                                                      |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `src/skins/files.ts`                           | Renders a skin ([packages/skins](../skins/)) into its stylesheet, its logos, and literal values |
| `src/skins/index.ts`                           | The skins, the shared tokens and the mark, read from packages/skins, and the routes' paths      |
| `src/skins/SkinHead.astro`, `SkinTester.astro` | The skin's stylesheet and favicon, and the temporary skin-testing banner                        |
| `src/styles/base.css`                          | What every element looks like on every site                                                     |

The [design system](../../docs/design-system.md) says how all of it is used.

## Using it from a project

A project imports from `@sortitionusa/astro/…`, a path alias onto `src/` set in
both its `tsconfig.json` (`compilerOptions.paths`) and, for its tests, its
Vitest config (`resolve.alias`). Its Astro config dedupes `astro`, so the
project's own copy is the one that runs. A project serving skins adds two
prerendered routes, `src/pages/skins/[skin]/skin.css.ts` and `[file].ts`, from
`skinCssPaths()` and `logoPaths()`.

## Checking it

```sh
npm ci
npm run ci   # eslint, prettier, astro check
```

`astro-pull-request.yml` runs the same on every pull request that touches it.
What a project makes of it is that project's own check, so a change here also
runs the `ci` and e2e of every project importing it
([docs/dev-workflow.md](../../docs/dev-workflow.md)).

# website

The main Sortition USA website: a static Astro 7 site, meant to serve the bare
domain, `sortitionusa.org`. Not deployed yet beyond per-branch previews, and not yet wired to
[chapter-sites](../chapter-sites/)' chapter data.

Needs Node 26.8.1 (see `.nvmrc`), the same as chapter-sites. Run commands from this directory.

```sh
nvm use
npm install
npm run dev      # localhost:4321
npm run build    # outputs to dist/
npm run preview  # build, then serve dist/ through wrangler, as a preview does
npm run ci       # lint, typecheck, unit tests and build, as CI does
npm run test:e2e # Playwright; needs `npx playwright install chromium` once
npm run lint:fix # ESLint --fix and Prettier --write
```

## Skins

Each folder in `public/skins` is a skin, and appears in the skin testing dropdown automatically. It holds:

- `skin.css`: starts with a comment naming the skin, like `/* Mushroom forest (style guide E) */`; then fonts, header sizes, five color groups, grayscale, buttons, and any other styles
- `logo-large.svg`, `logo-horizontal.svg`, `favicon.svg`: the logo in the skin's colors

To make one, copy an existing folder, rename it, change the name in the first line of `skin.css`, edit the rest, and replace the `fill` colors in the SVGs. Keep the variable names the same. The words in the logos are outlines, so changing their font means redrawing them. Restart the dev server to list a new folder.

Link to a particular skin with `/?skin=my-skin`.

## CI and previews

`website-pull-request.yml` runs on every pull request that touches this
directory or a `website-` workflow: `npm run ci`, a dry run of the preview
deploy, and the Playwright suite in `tests/e2e`, which only checks that each
page renders with its skin and that nothing it loads is missing. Once those
pass it uploads a version of the Worker in `wrangler.jsonc`'s `preview`
environment (`web-preview`) under an alias named for the branch, and comments
the URL on the pull request:

```
https://<branch>-web-preview.sortition-usa.workers.dev
```

The Worker has no script, only `dist/`, so it reads no Host header and the
workers.dev alias URL is the whole preview. That is why the website has nothing
like chapter-sites' preview router.

`website-preview-teardown.yml` deletes a branch's versions when its pull request
closes, and `website-preview-sweep.yml` deletes, weekly, every preview with no
open pull request behind it. Both use `scripts/preview-cleanup.mjs`, a copy of
chapter-sites' (`apps/chapter-sites/docs/environments.md#when-a-preview-goes-away`
explains why it calls the REST API and why the newest version survives).

### Setting previews up, once

1. A GitHub Environment named `website-preview`, holding a
   `CLOUDFLARE_API_TOKEN` secret with Account → Workers Scripts:Edit, and a
   `CLOUDFLARE_ACCOUNT_ID` variable. Environment secrets do not inherit, so
   chapter-sites-preview's token is invisible here.
2. Create the Worker, which `versions upload` needs to exist. From this
   directory, signed in to the account:

   ```sh
   npm run build
   npx wrangler deploy --env preview
   ```

   Having no routes, what it deploys is reached only at
   `web-preview.sortition-usa.workers.dev`.

A pull request from a fork gets no preview, because GitHub withholds the token
from a fork's run.

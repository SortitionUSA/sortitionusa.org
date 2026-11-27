# website

The main Sortition USA website: a static Astro 7 site, meant to serve the bare
domain, `sortitionusa.org`. Not deployed yet beyond per-branch previews, and not yet wired to
[chapters](../chapters/)' chapter data.

Needs Node 26.8.1 (see `.nvmrc`), the same as chapters. Run commands from this directory.

```sh
nvm use
npm install
npm run db:migrate:local  # the local D1 the build reads people from; again after a migration
npm run dev      # localhost:4321
npm run build    # outputs to dist/
npm run preview  # build, then serve dist/ through wrangler, as a preview does
npm run ci       # lint, typecheck, unit tests and build, as CI does
npm run test:e2e # Playwright; needs `npx playwright install chromium` once
npm run lint:fix # ESLint --fix and Prettier --write
```

## Skins

The skins are data in [packages/skins](../../packages/skins/), shared with any
project that wants them; that README says how to add one. This site renders each
into `/skins/<skin>/skin.css`, `logo-large.svg`, `logo-horizontal.svg` and
`favicon.svg` at build time (`src/pages/skins/[skin]/`), so a new folder appears
in the skin testing dropdown and on `/skins` without touching anything here.
Restart the dev server to list one.

Link to a particular skin with `/?skin=my-skin`.

## CI and previews

`website-pull-request.yml` runs on every pull request that touches this
directory or a `website-` workflow: `npm run ci`, a dry run of the preview
deploy, and the Playwright suite in `tests/e2e`, which only checks that each
page renders with its skin and that nothing it loads is missing. Once those
pass, the shared database deploys to the preview database — the one every
preview of every project shares (`packages/database/README.md#deploying`) — and
the preview job builds against it and uploads a version of the Worker in `wrangler.jsonc`'s `preview`
environment (`website-preview`) under an alias named for the branch, and comments
the URL on the pull request:

```
https://<branch>-website-preview.sortition-usa.workers.dev
```

The Worker has no script, only `dist/`, so it reads no Host header and the
workers.dev alias URL is the whole preview. That is why the website has nothing
like chapters' preview router.

`website-preview-teardown.yml` deletes a branch's versions when its pull request
closes, and `website-preview-sweep.yml` deletes, weekly, every preview with no
open pull request behind it. Both use `scripts/preview-cleanup.mjs`, a copy of
chapters' (`apps/chapters/docs/environments.md#when-a-preview-goes-away`
explains why it calls the REST API and why the newest version survives).

### Setting previews up, once

1. A GitHub Environment named `website-preview`, holding a
   `CLOUDFLARE_API_TOKEN` secret with Account → Workers Scripts:Edit and
   Account → D1:Edit (the build reads the preview database), and a
   `CLOUDFLARE_ACCOUNT_ID` variable. Environment secrets do not inherit, so
   chapters-preview's token is invisible here. The migrations run under
   `database-preview`, which needs its own token
   ([packages/database/README.md](../../packages/database/README.md#deploying)).
2. Create the Worker, which `versions upload` needs to exist. From this
   directory, signed in to the account:

   ```sh
   npm run build
   npx wrangler deploy --env preview
   ```

   Having no routes, what it deploys is reached only at
   `website-preview.sortition-usa.workers.dev`.

A pull request from a fork gets no preview, because GitHub withholds the token
from a fork's run.

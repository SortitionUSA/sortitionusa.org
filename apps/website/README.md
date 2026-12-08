# website

The main Sortition USA website: a mostly static Astro 7 site, meant to serve the bare
domain, `sortitionusa.org`, though production is at
`website.sortition-usa.workers.dev` until that moves off Squarespace
([Staging and production](#staging-and-production)). Its leadership and
chapters pages are built from the shared database that [chapters](../chapters/)
also uses.

Needs Node 26.8.1 (see `.nvmrc`), the same as chapters. Run commands from this directory.

```sh
nvm use
npm install
npm run db:migrate:local  # the local D1 the site reads people and chapters from; again after a migration
npm run db:seed:local     # optional: sample chapters, from the Google Sheet the site used to read
npm run dev      # localhost:4322, beside chapters on 4321
npm run build    # outputs to dist/
npm run preview  # build, then serve dist/ through wrangler, as a preview does
npm run ci       # lint, typecheck, unit tests and build, as CI does
npm run test:e2e # Playwright; needs `npx playwright install chromium` once
npm run lint:fix # ESLint --fix and Prettier --write
```

## Skins

The skins are data in [packages/skins](../../packages/skins/), shared with any
project that wants them; that README says how to add one. This site renders each,
through [packages/astro](../../packages/astro/), into `/skins/<skin>/skin.css`,
`logo-large.svg`, `logo-horizontal.svg`, `favicon.svg`, and dark versions of the
two logos (`logo-large-dark.svg`, `logo-horizontal-dark.svg`) at build time
(`src/pages/skins/[skin]/`), and a style guide for each at `/guides/<skin>`
(`src/pages/guides/[skin].astro`), so a new folder appears in the skin testing
dropdown, on `/skins` and as a guide without touching anything here.
Restart the dev server to list one.

Link to a particular skin with `/?skin=my-skin`.

## CI and previews

`website-pull-request.yml` runs on every pull request that touches this
directory or a `website-` workflow. It validates through `_website-validate.yml`:
`npm run ci`, a dry run of each environment's deploy, and the Playwright suite in `tests/e2e`, which only checks that each
page renders with its skin and that nothing it loads is missing. Once those
pass, the shared database deploys to the preview database — the one every
preview of every project shares (`packages/database/README.md#deploying`) — and
the preview job builds against it and uploads a version of the Worker in `wrangler.jsonc`'s `preview`
environment (`website-preview`) under an alias named for the branch, linked from
the pull request as its `website-preview` deployment:

```
https://<branch>-website-preview.sortition-usa.workers.dev
```

A preview links each chapter to the same branch's chapters preview (its
`CHAPTER_ORIGIN` in `wrangler.jsonc`, which the workflow points at chapters'
alias for the branch); on a branch that doesn't change chapters there is none,
and those links don't resolve. The wiki has no previews, so a preview's menu
links to staging's (`WIKI_ORIGIN`).

The Worker renders `/chapters` from the shared database and serves `/people/`
from the shared people-media bucket; everything else is the static build.
Nothing reads the Host header,
so the workers.dev alias URL is the whole preview, which is why the website has
nothing like chapters' preview router.

`website-preview-teardown.yml` deletes a branch's versions when its pull request
closes, and `website-preview-sweep.yml` deletes, weekly, every preview with no
open pull request behind it. Both use `scripts/preview-cleanup.mjs`, a copy of
chapters' (`apps/chapters/docs/environments.md#when-a-preview-goes-away`
explains why it calls the REST API and why the newest version survives).

### Setting previews up, once

1. A GitHub Environment named `website-preview`, holding a
   `CLOUDFLARE_API_TOKEN` secret with Account → Workers Scripts:Edit and
   Account → D1:Edit (the build reads the preview database, and the Worker binds
   it), and a
   `CLOUDFLARE_ACCOUNT_ID` variable. Environment secrets do not inherit, so
   chapters-preview's token is invisible here. The migrations run under
   `database-preview`, which needs its own token
   ([packages/database/README.md](../../packages/database/README.md#deploying)).
2. Run the "Bootstrap environment" workflow for `preview`, which creates the
   Worker that `versions upload` needs to exist. Having no routes, what it
   deploys is reached only at `website-preview.sortition-usa.workers.dev`.

A pull request from a fork gets no preview, because GitHub withholds the token
from a fork's run.

## Staging and production

`deploy-staging.yml` (on a push to `main`) and `deploy-production.yml` (on a
push to `env/production`) deploy every project per environment: they validate
each, migrate the shared database, and then deploy chapters and this site side
by side. `_website-deploy.yml` builds against the environment's database, which
is why a change to the people is a deploy and not an edit here, and runs
`wrangler deploy`. The "Bootstrap environment" workflow makes the first deploy
the same way.

| Environment | Worker            | Served at                                   |
| ----------- | ----------------- | ------------------------------------------- |
| staging     | `website-staging` | `https://sortitionusa.dev`                  |
| production  | `website`         | `https://website.sortition-usa.workers.dev` |

Production is on workers.dev on purpose. The bare domain is the Squarespace
site, and a route in `wrangler.jsonc` would take it over on the next deploy;
the comment on `env.production` there says what moving it takes.

Each needs a GitHub Environment, `website-staging` and `website-production`,
holding a `CLOUDFLARE_API_TOKEN` with Account → Workers Scripts:Edit and
Account → D1:Edit, and a `CLOUDFLARE_ACCOUNT_ID` variable. Staging's token also
needs Zone → Zone:Read and Zone → Workers Routes:Edit on `sortitionusa.dev`, for
its route, and staging needs a proxied DNS record for `sortitionusa.dev` itself.

`www.sortitionusa.dev` redirects to the bare domain. chapters' `*.sortitionusa.dev/*`
route matches `www`, so the redirect is a Single Redirect rule on the zone, which
runs before either Worker. The Bootstrap workflow adds it, with a proxied `www`
DNS record, if either is missing (`_website-www-redirect.yml`), which needs
Zone → DNS:Edit and Zone → Single Redirect:Edit on staging's token as well.
Production is skipped: its `www` is Squarespace's until the website moves.

## The Squarespace pages

The shop and donations stay on Squarespace, which has the products, the cart,
checkout and payments, but the pages readers reach from the menu are drawn like
this site. Every Squarespace page loads this site's `/embed/squarespace.css` and
`/embed/squarespace.js` (`src/lib/squarespacePages.ts`), from the site-wide code
injection, and only the pages listed in `SQUARESPACE_SKINNED_PAGES`
(`packages/astro`'s `src/organization/squarespace.ts`) use them. On those, the
script hides Squarespace's header and footer, draws this site's bands on its
waves in their place, with a Cart link for the hidden header's cart, and sets
the page's ground, type, links and buttons in the default skin. Every other
page, `/store` and its product pages included, keeps Squarespace's look, as do
the cart and checkout.

Both files are built with the site, so a change to the skin, the menu or the
bands reaches every listed page with the next deploy, and nothing in
Squarespace is edited again. To draw another page this way, build it in
Squarespace, add its path to `SQUARESPACE_SKINNED_PAGES`, and deploy; to give a
page back its own look, take its path out.

The bands are `src/organization/bands.ts`, which the wiki draws too. The menu
has no Login or Members, since only this site's own origin is told whether a
reader is signed in. Links to this site take the origin the script was loaded
from, so the snippet names the environment's website; the wiki and Join are
the build's.

Set up once, in Squarespace, under Settings → Developer Tools → Code Injection
→ Header:

```html
<link rel="stylesheet" href="https://website.sortition-usa.workers.dev/embed/squarespace.css" />
<script src="https://website.sortition-usa.workers.dev/embed/squarespace.js"></script>
```

with production's origin. The shop is a page with the slug `shop` and a
Product block for each product; Squarespace keeps the products themselves under
`/store`, so that collection keeps its slug.

### When this site takes the bare domain

Squarespace moves to `store.sortitionusa.org` (`store` is reserved, so no
chapter can take it). In this order:

1. In Cloudflare, a `CNAME` for `store` to `ext-cust.squarespace.com`, **DNS
   only**: proxied, chapters' `*.sortitionusa.org/*` route would answer it.
2. In Squarespace, connect `store.sortitionusa.org` and make it the primary
   domain.
3. `SQUARESPACE` becomes `https://store.sortitionusa.org`, deployed with the
   other projects.
4. The bare domain moves to this site (`wrangler.jsonc`, `env.production`).
5. The code injection's origin becomes `https://sortitionusa.org`.

From then, `/shop`, `/store` and anything under `/store/` here redirect to the
same path on Squarespace, so an old link to the shop or a product still reaches
it.

## The contact form

`/contact` keeps each message in the shared database's `contact_messages`
table (migration `0027`) and emails it through Resend to `CONTACT_TO_EMAIL`,
with the sender as Reply-To. Cloudflare Turnstile checks that a person sent it.
Each environment's addresses are vars in `wrangler.jsonc`; only production's
`CONTACT_TO_EMAIL` is the organization's, and the others send to the mailbox
staging's chapters emails reply to. The addresses the governance page and the
privacy policy show are vars too (`BOARD_EMAIL`, `EXECUTIVE_DIRECTOR_EMAIL`,
`PRIVACY_EMAIL`), built into those pages, so changing one is a deploy.

Locally and in previews it uses Turnstile's published test keys, which always
pass. Locally there's no `RESEND_API_KEY`, so a message is kept and not sent;
to send one, put the key in `.dev.vars`. A preview sends only if its Worker
has the key.

Staging and production each need, once:

1. A Turnstile widget in the Cloudflare dashboard, for `sortitionusa.dev`,
   `sortitionusa.org` and `website.sortition-usa.workers.dev`, one for both.
   Its site key, which is public, is staging's and production's
   `TURNSTILE_SITE_KEY`; a new widget means changing both.
2. The widget's secret key and the Resend key, as secrets:

   ```sh
   npx wrangler secret put TURNSTILE_SECRET_KEY --env staging
   npx wrangler secret put RESEND_API_KEY --env staging
   ```

   and the same with `--env production`. Without the Turnstile secret every
   message is refused; without the Resend key messages are kept but not sent.

Messages are read from the table for now; nothing shows them yet.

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
npm run db:migrate:local  # the local D1 the site reads people and chapters from, shared with chapters; again after a migration
npm run db:seed:local     # optional: sample chapters, from the Google Sheet the site used to read
npm run dev      # sortitionusa.localhost:4322
npm run dev:all  # this and chapters together, signing in across both (below)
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
environment (`website-preview`) under the branch's alias, linked from the pull
request as its `website-preview` deployment:

```
https://<alias>--www.sortitionusa-previews.dev
```

That is on the previews zone, beside the same branch's chapters preview
(`<alias>--accounts…`, `<alias>--<slug>…`), so the handoff's cookie reaches it
and its account pages sign in as they do deployed. chapters' previews router
(apps/chapters/preview/router) answers the zone and fetches this upload's alias
URL for `<alias>--www`, which is why the alias is the branch's one alias, the
same chapters' preview has (`packages/astro/preview/alias.mjs`). The workflow
wraps the build's entry, as chapters' does, so the Worker answers as the
hostname the router forwards rather than as workers.dev
(`packages/astro/preview/wrap-entry.mjs`); opened at its workers.dev alias URL
directly, a page it renders on request redirects to the zone, while a
prerendered one is served there as is, off the shared cookie domain. Links to
chapters go to the same branch's chapters preview (`CHAPTER_ORIGIN`), and
signing in happens there: each project previews a branch that changes the
other too, so a branch with one preview has both. The wiki has no
previews, so a preview's menu links to staging's (`WIKI_ORIGIN`).

`website-preview-teardown.yml` deletes a branch's versions when its pull request
closes, and `website-preview-sweep.yml` deletes, weekly, every preview with no
open pull request behind it. Both use the shared cleanup,
`packages/astro/preview/cleanup.mjs`
(`apps/chapters/docs/environments.md#when-a-preview-goes-away` explains why it
calls the REST API and why the newest version survives).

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
   Worker that `versions upload` needs to exist.
3. Give the Worker the previews router's shared secret, the one chapters'
   preview Worker and the router hold (apps/chapters/preview/README.md): without
   it the entry believes no forwarded hostname, so the preview answers as
   workers.dev and its forms fail Astro's origin check. `versions secret put`,
   as chapters' does (`apps/chapters/docs/environments.md`, step 6).

   ```sh
   printf '%s' "$SECRET" | npx wrangler versions secret put PREVIEW_SHARED_SECRET --env preview
   ```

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

| Environment | Worker            | Served at                  |
| ----------- | ----------------- | -------------------------- |
| staging     | `website-staging` | `https://sortitionusa.dev` |
| production  | `website`         | `https://sortitionusa.org` |

Production's route takes the bare domain from the Squarespace site: its DNS
record has to be replaced by a proxied one before the route answers there.

Each needs a GitHub Environment, `website-staging` and `website-production`,
holding a `CLOUDFLARE_API_TOKEN` with Account → Workers Scripts:Edit and
Account → D1:Edit, and a `CLOUDFLARE_ACCOUNT_ID` variable. Each token also
needs Zone → Zone:Read and Zone → Workers Routes:Edit on its zone, for its
route, and each environment a proxied DNS record for the bare domain itself.

`www` redirects to the bare domain. chapters' `*.sortitionusa.dev/*`
route matches `www`, so the redirect is a Single Redirect rule on the zone, which
runs before either Worker. The Bootstrap workflow adds it, with a proxied `www`
DNS record, if either is missing (`_website-www-redirect.yml`), which needs
Zone → DNS:Edit and Zone → Single Redirect:Edit on the token as well. An
existing `www` record is left alone, so production's, Squarespace's, has to be
deleted first.

## Signing in

The global admin (`/admin`, `/admin/chapters`, `/admin/roles`, `/admin/members`)
and becoming a member (`/join`) are pages someone is signed in on. They sign in
on chapters' accounts host (`accounts.<root domain>`), which hands the browser
back here with a single-use handoff, as it does to a chapter; this site then
holds a session of its own, host-only, in the shared database's `sessions`
table. apps/chapters' [docs/auth.md](../chapters/docs/auth.md) says how, and
`src/lib/accountRequest.ts` is this site's half: only these pages and the
routes behind them (`/api/auth/`, `/_actions/`) load a session, under their own
security headers, and every other page is as it was. The code both apps run is
`packages/accounts`.

A deployed site needs two secrets, which the actions here read as chapters'
do: `SQUARESPACE_API_KEY`, for the mailing-list contact `/join` updates, and
`WIKI_OIDC_CLIENT_SECRET`, for ending someone's wiki sessions when a global
admin revokes them.

```sh
npx wrangler secret put SQUARESPACE_API_KEY --env staging
npx wrangler secret put WIKI_OIDC_CLIENT_SECRET --env staging
```

The handoff's one shared cookie is scoped to the root domain, so signing in
needs this site on it. It is everywhere: locally, `npm run dev:all` runs this
site and chapters together under `sortitionusa.localhost`
([packages/database's README](../../packages/database/README.md#locally)), and a
preview is at `<alias>--www` on the previews zone ("CI and previews", above).
apps/chapters' e2e suite runs both sites on one test domain, and is where these
pages are tested.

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

## The invite page

`/invite` is the invite from Squarespace's "Spread the Word" page. The site
sends no invite: each of the form's send buttons opens Gmail, Outlook, Yahoo or
the device's own email app with the invite written, to send from the visitor's
own address, and the page says thanks. That way the site never emails a
stranger's words to a list a stranger typed. Turnstile checks a person sent it,
with the contact form's keys (above); the envelope dot and its thanks are the
contact form's too (`src/components/EnvelopeIntro.astro`).

The site keeps nothing of an invite. Squarespace's page sent each sender's name
and their friends' addresses to a Google Sheet; this one keeps no one's address.
A count of each signed-in member's invites is planned for once the chapters app
and this site are one, when the invite can see who is signed in.

## The donation form

`/donate` asks what a gift is for (where it's needed most, or a chapter),
how it's listed (by name, anonymously, or in someone else's name), the amount
(one of four, or another from $5 to $50,000, `MIN_AMOUNT` and `MAX_AMOUNT` in
`src/lib/donation.ts`) and how often. Turnstile checks a person sent it, with
the contact form's keys (above). The site keeps the form as a pledge in the
shared database's `donation_pledges` table (migration `0030`), which replaces
the sponsorship form's Google Sheet, then sends the donor to a Stripe
Checkout page for that amount: a one-time payment, or a subscription billed
monthly. Stripe sends them back to `/donate?thanks`.

Stripe then tells the site, through a webhook at `/donate/stripe-webhook`,
who paid and each payment, one-time or monthly, into `donation_payments`. A
pledge with no payment was never paid. The webhook reads only requests signed
with its secret, and acts only on payments this site started (each carries
`source: sortitionusa-website` in its metadata), since the Stripe account
takes Substack's payments too.

The chapters it lists are the database's on request, as the chapters page
reads them. A link can choose the gift, as that page's Sponsor buttons and
sponsorship levels do (`pledgeFromLink` in `src/lib/donation.ts`):
`?chapter=<name>` a chapter, `?fund=general` or `chapter`, `?amount=<dollars>`
one of the four or another within the limits, and `?frequency=monthly` or
`once`. A chapter is never chosen unless the link or the donor chooses it.

Pledges and payments are read from the tables, or in Stripe's dashboard, for
now; nothing shows them yet. The tables record only what was paid: a refund,
a dispute or a cancelled monthly gift is Stripe's alone, so a total from
`donation_payments` counts money that may have gone back. Count from Stripe
until the webhook records those too.

Locally there's no Stripe key, so the form refuses to go on to pay. To try
it, put a test-mode `STRIPE_SECRET_KEY` (`sk_test_…`) in `.dev.vars`, and to
receive the webhook, run the Stripe CLI's
`stripe listen --forward-to localhost:4322/donate/stripe-webhook` and put the
`whsec_…` it prints there as `STRIPE_WEBHOOK_SECRET`.

Staging and production each need, once:

1. A webhook endpoint in Stripe's dashboard (Developers → Webhooks), at
   `https://<the site>/donate/stripe-webhook`, sending
   `checkout.session.completed`, `checkout.session.async_payment_succeeded`
   and `invoice.paid`. Staging's is in test mode, production's live.
2. The account's secret key and the endpoint's signing secret, as secrets:

   ```sh
   npx wrangler secret put STRIPE_SECRET_KEY --env staging
   npx wrangler secret put STRIPE_WEBHOOK_SECRET --env staging
   ```

   with test-mode values for staging, and the same with `--env production`
   and live ones. Without the key the form refuses to go on to pay; without
   the webhook secret, gifts are paid but not recorded here.

3. In Stripe's settings, its customer emails: a receipt for each payment,
   and a link in them to the customer portal, where a monthly donor changes
   their card or stops giving.

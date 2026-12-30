# website

The main Sortition USA website: a mostly static Astro 7 site serving the bare
domain: `sortition.us` in production for now, until the organization settles
its domain ([Staging and production](#staging-and-production)). Its leadership
and chapters pages read the shared database that
[chapters](../chapters/) also uses.

Needs Node 26.8.1 (see `.nvmrc`), the same as chapters. Run commands from this directory.

```sh
nvm use
npm install
npm run db:migrate:local  # the local D1 the site reads people and chapters from, shared with chapters; again after a migration
npm run db:seed:local     # optional: sample chapters, All Sorts NYC among them (scripts/local-chapters.sql)
npm run dev      # sortitionusa.localhost:4322
npm run dev:all  # this and chapters together, signing in across both (below)
npm run build    # outputs to dist/
npm run preview  # build, then serve dist/ through wrangler, as a preview does
npm run ci       # lint, typecheck, unit tests and build, as CI does
npm run test:e2e # Playwright; needs `npx playwright install chromium` once
npm run lint:fix # ESLint --fix and Prettier --write
```

## Skins

The skins are data in [packages/skins](../../packages/skins/), whose README
says how to add one. At build time this site renders each, through
[packages/astro](../../packages/astro/), into `/skins/<skin>/skin.css`, its
logos and favicon (`src/pages/skins/[skin]/`), and a style guide
(`src/components/StyleGuide.astro`). The default skin's is the organization's
official one, at `/style-guide`; the others are at `/guides/<skin>`. Each logo
there downloads as an SVG or a PNG. So a new folder appears in the account page's
choice of skins ([design system](../../docs/design-system.md#choosing-a-skin))
and as a guide without touching anything here. Restart the dev server to list
one.

## CI and previews

`website-pull-request.yml` runs on every pull request that touches this
directory or a `website-` workflow. It validates through `_website-validate.yml`:
`npm run ci`, a dry run of each environment's deploy, and the Playwright suite
in `tests/e2e`. Once those pass, the shared database deploys to the preview
database every preview shares (`packages/database/README.md#deploying`), and
the preview job builds against it and uploads a version of the Worker in
`wrangler.jsonc`'s `preview` environment (`website-preview`) under the
branch's alias, linked from the pull request as its `website-preview`
deployment:

```
https://<alias>--www.sortitionusa-previews.dev
```

That is on the previews zone, beside the same branch's chapters preview
(`<alias>--accounts…`, `<alias>--<slug>…`), so the handoff's cookie reaches it
and its account pages sign in as they do deployed. chapters' previews router
(apps/chapters/preview/router) answers the zone and fetches this upload's
alias URL for `<alias>--www`, so the alias is the branch's one alias, the same
chapters' preview has (`packages/astro/preview/alias.mjs`). The workflow wraps
the build's entry, as chapters' does, so the Worker answers as the hostname
the router forwards (`packages/astro/preview/wrap-entry.mjs`); opened at its
workers.dev alias URL directly, a page rendered on request redirects to the
zone. Links to chapters go to the same branch's chapters preview
(`CHAPTER_ORIGIN`), where signing in happens: a branch that changes either
project previews both. The wiki has no previews, so a preview's menu links to
staging's (`WIKI_ORIGIN`).

`website-preview-teardown.yml` deletes a branch's versions when its pull request
closes, and `website-preview-sweep.yml` deletes, weekly, every preview with no
open pull request behind it. Both use the shared cleanup,
`packages/astro/preview/cleanup.mjs`
(`apps/chapters/docs/environments.md#when-a-preview-goes-away` explains why it
calls the REST API and why the newest version survives).

### Setting previews up, once

1. A GitHub Environment named `website-preview`, holding a
   `CLOUDFLARE_API_TOKEN` secret with Account → Workers Scripts:Edit and
   Account → D1:Edit (the build reads the preview database, and the Worker
   binds it), and a `CLOUDFLARE_ACCOUNT_ID` variable. Environment secrets do
   not inherit, so chapters-preview's token is invisible here. The migrations
   run under `database-preview`, which needs its own token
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
by side. `_website-deploy.yml` builds for the environment and runs
`wrangler deploy`. The "Bootstrap environment" workflow makes the first deploy
the same way.

| Environment | Worker            | Served at                  |
| ----------- | ----------------- | -------------------------- |
| staging     | `website-staging` | `https://sortitionusa.dev` |
| production  | `website`         | `https://sortition.us`     |

Production has no wiki yet, so its menu goes without the Wiki item:
`WIKI_ORIGIN` is left out of its vars, which `build-vars.mjs` allows for the
environments it names in `WITHOUT_WIKI` alone.

Each needs a GitHub Environment, `website-staging` and `website-production`,
holding a `CLOUDFLARE_API_TOKEN` with Account → Workers Scripts:Edit,
Account → D1:Edit, and Zone → Zone:Read and Zone → Workers Routes:Edit on its
zone, and a `CLOUDFLARE_ACCOUNT_ID` variable. Each zone needs a proxied DNS
record for the bare domain, for the route to answer.

`www` redirects to the bare domain. chapters' `*.<root domain>/*` route
matches `www`, so the redirect is a Single Redirect rule on the zone, which
runs before either Worker. The Bootstrap workflow adds it, with a proxied `www`
DNS record, if either is missing (`_website-www-redirect.yml`), which needs
Zone → DNS:Edit and Zone → Dynamic URL Redirects:Edit on the token as well. An
existing `www` record is left alone, so one pointing anywhere else has to be
deleted first.

## The leadership page

The about page's leadership (`/about#leadership`, where `/leadership` redirects) is made from
accounts, read as it's asked for
(packages/accounts' `db/leadership.ts`). Someone is on it when they hold a
title, lead a team or chair a public chapter; have a photo, a handle and a bio; and
chose to be, on `/account`. Titles are rows in `titles`, and a global admin
gives them at `/admin/people`, with a member's roles. A title carries no
permission: what someone may do is their roles'.

The members' governance page (`/members/governance#board`) lists the board the same way:
everyone holding the Board Chair or Board Member title, whether or not they chose to be on
the leadership page, each with only the photo, handle and bio they let the reader see.

On `/account` each person also chooses who sees their photo, handle and bio
elsewhere ([chapters' data
model](../chapters/docs/data-model.md#who-sees-what-of-a-person)).
The leadership shows all three to everyone, as its checkbox says. The
chapters page reads no session, so it shows a chair only what they make
public: a Lotty Dot for their photo and no name otherwise.

## Signing in

The global admin (`/admin` and the pages its sidebar lists: people, chapters,
roles, teams and donations), becoming a member (`/join`), your account
(`/account`) and the members' home (`/members`) are pages someone is, or may
be, signed in on. They sign in on
chapters' accounts host (`accounts.<root domain>`), which hands the browser
back here with a single-use handoff, as it does to a chapter; this site then
holds a session of its own, host-only, in the shared database's `sessions`
table. apps/chapters' [docs/auth.md](../chapters/docs/auth.md) says how, and
`src/lib/accountRequest.ts` is this site's half: only these pages and the
routes behind them (`/api/auth/`, `/_actions/`) load a session, under their
own security headers; every other page reads none. The code both apps run is
`packages/accounts`.

A deployed site needs two secrets, which the actions here read as chapters'
do: `SQUARESPACE_API_KEY`, for the mailing-list contacts `/join` and Subscribe
update, and `WIKI_OIDC_CLIENT_SECRET`, for ending someone's wiki sessions when
a global admin revokes them.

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

## Joining

`/members` is a member's home, and sends anyone else to `/join`. The homepage
links to `/join`, and hides its membership buttons once the header's script
learns someone is signed in (`data-show="signed-out"`).

`/join` is what membership is and becoming a member, in steps on one page, by
`?step=`. The logic is `src/lib/join.ts`.

1. **Sign up** is the form: first and last name, an address, news or not, and
   agreement to the mission and the Code of Conduct. When the address names a
   chapter (`?chapter=`, which a chapter's `/signup` and the accounts host's
   lead to), the chapter's own membership text comes first, then what national
   membership offers (`src/components/MemberBenefits.astro`).
   Sending it:
   - **Signed in**, the account is theirs by their session: it is made a member
     at once, and goes on to the welcome.
   - **Signed out**, nobody has proven the address, so Turnstile checks a person
     sent it. An address with no account becomes a member at once with the
     names typed, and is mailed a link that confirms the address by signing in
     and returns to the welcome. News waits for that link too: the contact is
     made without consent, the link carries the choice, and following it gives
     it. An address that already has an account changes nothing, since whoever
     typed it may not own it, and is mailed a link to sign in and finish
     joining. A blocked address is sent nothing. All three are shown the same
     **Check your email** (`confirm`).
   - **"I’m already a member"** skips the form. Signed out, it goes to log in,
     then joins the chapter named, if any, and returns to the chapter's site; with
     no chapter, to `/members`. The chapter is kept in a 30-minute cookie while
     they log in, not read from the address they return to, so a link can't join
     whoever follows it. A sign-in link opened in another browser has no
     cookie: it comes back to this page, signed in, where the button joins at
     once. A chapter that approves its members shows next steps instead, which
     say it has yet to.
2. **Welcome** offers an optional questionnaire, answered as the member signed
   in. What they say about themselves, they change on `/account`.
3. **Next steps**: saying how they'll contribute, donating, a chapter if they're in none, an intro meeting, and
   the members' home.

Until the questionnaire is answered or skipped, a first join is unfinished
(`join_progress`, migration `0036`): a sign-in for a chapter or this site, and
a visit to `/join` signed in, go on to the welcome (apps/chapters'
docs/auth.md, "Signing up"), so leaving the page, or a link that expired
before it was followed, doesn't end it.

Welcome and next steps are a member's alone: anyone else is sent back to the
form, so nobody gets past signing up without confirming their address.

Joining updates the mailing list and tells a chapter's admins (packages/accounts'
`squarespace/contacts.ts`, `accounts/chapterNotice.ts`). Turnstile's script and
frame are the one widening of `script-src` the account pages' security headers
allow, on `/join` alone. Chapters' e2e suite, which runs this site with
`ENABLE_TEST_HOOKS`, joins without Turnstile; no deployed environment
sets it.

The Subscribe page's newsletter form is not joining: it makes no account.
Turnstile checks a person sent it, and it mails the address a link
(`src/lib/subscribe.ts`, kept hashed in `newsletter_confirmations`, migration
`0033`, good for two days). The link opens the page asking to confirm; only its
Confirm button, which spends the link, adds the address to the mailing list,
consenting to news. A button, not the link itself, so a mail scanner that
opens links can't subscribe anyone. Locally, with no `RESEND_API_KEY`, the
link is printed to the dev server's console instead.

A global admin can make the whole mailing list members at once: `/admin/people`
takes Squarespace's contacts export, previews what it will do, and on
confirming makes each contact a national member, as a signed-out sign-up is,
but without mailing anyone and with no public name; an existing account
keeps its own (packages/accounts' `accounts/contactImport.ts`;
apps/chapters' docs/rbac.md, "National members").

## Selections

`/members/selections` chooses members at random, in proportion to the groups
they belong to: for a board, say, or an assembly. Every chapter's are here
beside Sortition USA's own, so there is one of each page. Who may do what is
apps/chapters' docs/rbac.md, "Selections"; the tables are in its
docs/data-model.md.

1. **Draft** (`/manage`), seen only by those who administer it. The size of
   each group follows the form as it changes (`/stats` answers it).
2. **Published.** Members see how the selection is made, whether they're in the
   pool and their own groups, and say whether they'll take part. Its settings
   can't change after this, except percentages already set by hand, which its admin may
   correct until the pool is frozen. An admin emails the invitations, in
   batches (`accounts/selectionNotice.ts`); a large membership takes more than
   one press, and each carries on from the last.
3. **Pool frozen.** Who is in it, and each one's group, are copied
   (`selection_pool`). Only now do members see how many each group has: shown
   sooner, it would tell them which answers have the best odds.
4. **Selected.** Seats are divided among the groups, then filled at random
   within each (`src/selections/draw.ts`), and alternates are ranked. Those
   selected are emailed. Nobody's name is published. An admin may remove people, giving a
   reason; an alternate takes each seat, from the same group if there is one,
   and members see the group and the reason.

A group's size, or how many are eligible, is shown exactly only from five up,
to admins too, and a larger one is blurred where subtracting the rest from the
total would give a small one away (`src/selections/features.ts`,
`shownCounts`). Admins are told which groups are empty and members aren't: "0"
beside "Under 5" could say which group someone they know is in. An admin could
still learn someone's answers, by trying rules one after another, or by
removing them and reading the group that is published. A removed member's
groups are withheld when fewer than five share them. Someone of several races
counts as one of them, picked at random but always the same for that selection.
Answers count only once their owner has saved them on a form saying they inform
selection (`member_surveys.confirmed_at`).

The paths in parentheses are packages/accounts'.

## The Squarespace pages

The shop stays on Squarespace, which has the products, the cart, checkout and
payments, but its pages are new ones drawn like this site; the Squarespace
site's existing pages are left exactly as they are. A new page opts in by
loading this site's `/embed/squarespace.css` and `/embed/squarespace.js`
(`src/lib/squarespacePages.ts`) from its own Page Header Code Injection. On it,
the script hides Squarespace's header and footer, draws this site's bands on
its waves in their place, with a Cart link for the hidden header's cart, and
sets the page's ground, type, links and buttons in the default skin. Squarespace
draws the product pages under `/store`, the cart and checkout in its own look.

Both files are built with the site, so a change to the skin, the menu or the
bands reaches those pages with the next deploy, and nothing in Squarespace is
edited again. To draw another new page this way, paste the snippet into its
Page Header Code Injection (the page's settings → Advanced), never the site-wide
one, which would draw every page this way:

```html
<link rel="stylesheet" href="https://sortition.us/embed/squarespace.css" />
<script src="https://sortition.us/embed/squarespace.js"></script>
```

The origin is the website's, production's here, and a page of another
environment's would name that one's. Links to this site take the origin the
script was loaded from; the wiki's is the build's. The bands are
`packages/astro`'s `src/organization/bands.ts`, which the wiki draws too. The
menu has no Login or Members, since only this site's own origin is told whether
a reader is signed in.

The shop is a page with the slug `shop` and a Product block for each product;
Squarespace keeps the products themselves under `/store`, so that collection
keeps its slug.

### The shop's address

The menu's Shop goes to `STORE` (`packages/astro`'s
`src/organization/store.ts`), `https://store.sortition.us`, which redirects to
the shop page, so moving the shop changes the redirect and not the sites. Set it
up once, on the `sortition.us` zone in Cloudflare, before a deploy puts `STORE`
in the menu:

1. A proxied `store` DNS record (an `AAAA` to `100::` will do; nothing answers
   it, as the redirect comes first).
2. A Single Redirect rule: hostname equals `store.sortition.us`, to
   `https://sortitionusa.org/shop`, 302 until the shop's address is settled.
   chapters' `*.sortition.us/*` route matches `store`, and the rule runs before
   any Worker, as `www`'s does. `store` is a reserved slug, so no chapter can
   take it.

### When this site takes the bare domain

Squarespace moves to `store.sortitionusa.org`. In this order:

1. In Cloudflare, a `CNAME` for `store` to `ext-cust.squarespace.com`, **DNS
   only**: proxied, chapters' `*.sortitionusa.org/*` route would answer it.
2. In Squarespace, connect `store.sortitionusa.org` and make it the primary
   domain.
3. `SQUARESPACE` becomes `https://store.sortitionusa.org`, and `STORE`
   `https://store.sortitionusa.org/shop`, deployed with the other projects.
4. The bare domain moves to this site (`wrangler.jsonc`, `env.production`).
5. The snippet on each page that loads it takes the origin
   `https://sortitionusa.org`.
6. The `store.sortition.us` redirect goes to `https://store.sortitionusa.org/shop`.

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

1. A Turnstile widget of its own in the Cloudflare dashboard, for its root
   domain: `sortitionusa.dev` for staging, `sortition.us` for production.
   Its site key, which is public, is that environment's `TURNSTILE_SITE_KEY`.
2. Its widget's secret key and the Resend key, as secrets:

   ```sh
   npx wrangler secret put TURNSTILE_SECRET_KEY --env staging
   npx wrangler secret put RESEND_API_KEY --env staging
   ```

   and the same with `--env production`. Without the Turnstile secret every
   message is refused; without the Resend key messages are kept but not sent.

Nothing shows the messages yet; they are read from the table.

## The invite page

`/invite` sends no invite: each of the form's send buttons opens Gmail,
Outlook, Yahoo or the device's own email app with the invite written, to send
from the visitor's own address, and the page says thanks. That way the site
never emails a stranger's words to a list a stranger typed, and it keeps
nothing of an invite. Turnstile checks a person sent it, with the contact
form's keys (above); the envelope dot and its thanks are the contact form's
too (`src/components/ThanksIntro.astro`).

## The donation form

`/donate` asks what a gift is for (where it's needed most, or a chapter),
how it's listed (by name, anonymously, or in someone else's name), the amount
(one of four, or another from $5 to $50,000, `MIN_AMOUNT` and `MAX_AMOUNT` in
`src/lib/donation.ts`) and how often. Turnstile checks a person sent it, with
the contact form's keys (above). The site then sends the donor to a Stripe
Checkout page for that amount: a one-time payment, or a subscription billed
monthly. Stripe sends them back to `/donate?thanks`.

Stripe is the only record of a gift: who paid, each payment, refunds and
cancellations, and, as metadata on the payment or subscription, what the donor chose. An empty one is left out:

| Metadata       | Holds                                                             |
| -------------- | ----------------------------------------------------------------- |
| `source`       | `sortitionusa-website`, as the account takes Substack's too       |
| `fund`         | `general`, where it's needed most, or `chapter`                   |
| `chapter`      | The chapter's slug                                                |
| `listing`      | `named`, `anonymous` or `tribute`                                 |
| `display_name` | The name to list; without one, a `named` gift goes by the payer's |
| `tribute_type` | `In honor of`, `In memory of` or `On behalf of`                   |
| `tribute_name` | Whose name a `tribute` is in                                      |

A monthly gift's are on its subscription, not on each month's payment. The
texts are what the donor typed: whatever shows them renders text, never
markup. Payments taken before a key was added don't have it, so add one here
before anything needs it.

The chapters it lists are the database's on request, as the chapters page
reads them. A link can choose the gift, as that page's Sponsor buttons and
sponsorship levels do (`pledgeFromLink` in `src/lib/donation.ts`):
`?chapter=<name>` a chapter, `?fund=general` or `chapter`, `?amount=<dollars>`
one of the four or another within the limits, and `?frequency=monthly` or
`once`. A chapter is never chosen unless the link or the donor chooses it.

Locally there's no Stripe key, so the form refuses to go on to pay. To try
it, put a sandbox's restricted key (`rk_test_…`, below) in `.dev.vars` as
`STRIPE_SECRET_KEY`.

Staging and previews each use a Stripe sandbox of their own, and production the
live account.

`STRIPE_SECRET_KEY` is a restricted key (`rk_…`), one per environment, never the
account's own secret key (`sk_…`), which could do anything to the account,
Substack's payments included. In Stripe's dashboard (Developers → API keys),
give it Checkout Sessions: Write, to start a payment, and leave the rest at
None. That is worked out from the one call the site makes and not yet tried
against Stripe: if a permission is missing, the form says the gift didn't go
through, and Stripe's answer is in the Worker's logs.

Staging and production each need, once:

1. A restricted key, as a secret:

   ```sh
   npx wrangler versions secret put STRIPE_SECRET_KEY --env staging
   npx wrangler versions deploy --env staging
   ```

   `versions secret put` saves the secret in a new version of the Worker, and
   nothing uses it until `versions deploy` puts that version live. Until then a
   plain `wrangler secret put` refuses. These are staging's, with its sandbox's
   key; production's are the same with `--env production` and the live
   account's. Without the key the form refuses to go on to pay.

2. In Stripe's settings, its customer emails: a receipt for each payment,
   and a link in them to the customer portal, where a monthly donor changes
   their card or stops giving.

To check staging once it's deployed, give once and monthly at `/donate`, with
Stripe's test card `4242 4242 4242 4242`, any future expiry and any CVC. In the
sandbox, the payment and the subscription should each hold the metadata above.

Previews share one Worker's secrets, so they need their sandbox's key once:

```sh
npx wrangler versions secret put STRIPE_SECRET_KEY --env preview
```

There's no `versions deploy` here: a preview is never deployed
([chapters' docs](../chapters/docs/environments.md#branch-previews), step 6), and
a preview already uploaded has the key from its next upload.

## The library

A member suggesting a video for `/library` needn't give its length or an image
if it is on YouTube or Vimeo: the site asks the service for them
(`src/lib/videoDetails.ts`). YouTube tells a video's length only to a key for
its API, so without `YOUTUBE_API_KEY` the form asks for a YouTube video's
length, and all else works.

To get a key, in the Google Cloud console enable the YouTube Data API v3 for a
project and create an API key restricted to that API. Then, for staging and
production each:

```sh
npx wrangler versions secret put YOUTUBE_API_KEY --env staging
npx wrangler versions deploy --env staging
```

Previews need only the first, with `--env preview`, as with Stripe's key above.
Locally, put it in `.dev.vars`.

## The zine

`/zines` offers a zine to print, and shows how to fold it. The members'
resources link there, and so does the QR code on the zine.
`public/downloads/sortition-usa-zine.pdf` is one letter sheet, landscape, that
folds into eight pages, and `sortition-usa-zine-fold-guide.pdf` is the page's
fold guide on a sheet of its own. Both are printed from `scripts/zine`, in the default skin's fonts and
colors:

```sh
node scripts/zine/build-zine.mjs
```

It also draws the preview on `/zines`, `src/assets/zine/preview.png`. Run it and
commit what it writes after changing either sheet, the default skin or the logo. It fails if a page's content runs into the margin a printer can't
reach. The guide's steps are `src/assets/zine/fold-steps.html`, which `/zines`
draws too. The QR codes are drawings of fixed addresses, each named in its
file's `<title>`: this site, `/zines` and a video on the assembly in Bend.

## The assemblies map

`/assemblies` mounts Democracy Without Politicians' world map of assemblies,
served from `public/vendor/dwp-map/`. The renderer is DWP's, from their private
`smash1gordon/sortition-map-code` repository, and DWP permits Sortition USA to
use, modify and publish it, including later updates, under GPL-3.0 here. That
covers the renderer only: not their repository's history or other files, their
data, or the feed's photos, which aren't cleared for reuse and stay off. This
site's own settings are `MAP_OPTIONS` in `src/lib/assembliesMap.ts`, and the
page sets the map's colors and fonts from the skin through its `--dwp-map-*`
variables. Links to one assembly are `/assemblies#dwp=1&event=<id>`
(`assemblyHref`, in the same file); DWP keeps published event IDs stable.

### Updating the renderer

`public/vendor/dwp-map/` is a git subtree of that repository's `release` branch,
which holds only the files DWP lets us publish. Never vendor another of its
branches: this repository is public, and theirs isn't. To take the latest
release, on a branch with nothing uncommitted, run from the repository's root
(it needs access to DWP's repository):

```sh
git subtree pull --squash --prefix=apps/website/public/vendor/dwp-map git@github.com:smash1gordon/sortition-map-code.git release
```

Then look at `/assemblies` before merging. Merge the pull request with a merge
commit: squashing or rebasing it loses the record of which release is vendored,
and the next pull fails or conflicts.

Don't edit the vendored files. Fix the renderer in DWP's repository, whose
`RELEASING.md` says how a change reaches `release`, and pull it from there.

### When the map doesn't load

The data is DWP's live feed, read from their server by the visitor's browser, so
it updates without a deploy here and can fail without one. If the browser's
console names CORS, a file in DWP's `dwp-feed/` directory has lost its
`Access-Control-Allow-Origin: *` header, which only DWP can restore.

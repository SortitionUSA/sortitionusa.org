# Setting up an environment

Everything needed to stand up a deployment of this app, in the order it has to
happen. Steps 1–3 are manual account setup; step 4 is a workflow that does the
rest.

For how the CI/CD workflows themselves fit together, see
[workflows.md](workflows.md).

## What an environment is

Three are defined, in the `env` block of `wrangler.jsonc`:

|            | Worker             | D1                 | R2                       | Root domain                 |
| ---------- | ------------------ | ------------------ | ------------------------ | --------------------------- |
| preview    | `chapters-preview` | `database-preview` | `chapters-media-preview` | `sortitionusa-previews.dev` |
| staging    | `chapters-staging` | `database-staging` | `chapters-media-staging` | `sortitionusa.dev`          |
| production | `chapters`         | `database`         | `chapters-media`         | `sortitionusa.org`          |

The top level of `wrangler.jsonc` is neither — it is the local environment for
`npm run dev`, `npm run preview` and the test suites, and deploys nothing.

Each deployed Worker resolves these at runtime:

| Name                      | Kind       | Set by                                                         |
| ------------------------- | ---------- | -------------------------------------------------------------- |
| `DB`                      | D1 binding | `wrangler.jsonc`; database created in step 4                   |
| `CHAPTER_MEDIA`           | R2 binding | `wrangler.jsonc`; bucket created in step 4                     |
| `PEOPLE_MEDIA`            | R2 binding | `wrangler.jsonc`, restating packages/database's bucket         |
| `ASSETS`                  | Assets     | `wrangler.jsonc`, served from `dist/client`                    |
| `SESSION`                 | KV binding | injected by `@astrojs/cloudflare`; see the note below          |
| `ROOT_DOMAIN`             | var        | `wrangler.jsonc`                                               |
| `GLOBAL_ADMIN_SUBDOMAIN`  | var        | `wrangler.jsonc` (`accounts`)                                  |
| `RESEND_FROM_EMAIL`       | var        | `wrangler.jsonc`                                               |
| `RESEND_FROM_NAME`        | var        | `wrangler.jsonc`; names the environment                        |
| `RESEND_REPLY_TO_EMAIL`   | var        | optional; set in staging, unset elsewhere                      |
| `RESEND_API_KEY`          | secret     | pushed by the bootstrap workflow; never in `wrangler.jsonc`    |
| `WIKI_ORIGIN`             | var        | `wrangler.jsonc`, staging and production only                  |
| `WIKI_OIDC_CLIENT_SECRET` | secret     | by hand, the same value as the wiki's; see below               |
| `SQUARESPACE_API_KEY`     | secret     | by hand; required in production, optional elsewhere; see below |

> **Signing in to the wiki.** Chapters is the wiki's OpenID Connect provider
> ([auth.md](auth.md#signing-in-to-the-wiki)), and the wiki is its client only
> where `WIKI_ORIGIN` and `WIKI_OIDC_CLIENT_SECRET` are both set. The secret is
> shared: generate one per environment and put the same value on both Workers,
> chapters' and the wiki's (apps/wiki/README.md, "Setting up an environment"):
>
> ```sh
> secret=$(openssl rand -hex 32)
> printf '%s' "$secret" | npx wrangler secret put WIKI_OIDC_CLIENT_SECRET --env staging
> printf '%s' "$secret" | (cd ../wiki && npx wrangler secret put WIKI_OIDC_CLIENT_SECRET --env staging)
> ```

> **The mailing list in Squarespace.** Production adds everyone who confirms a
> sign-up to the Squarespace site's contacts ([auth.md](auth.md#signing-up)) with an API key
> made in Squarespace's Developer API Keys settings, with the Contacts
> permission:
>
> ```sh
> npx wrangler secret put SQUARESPACE_API_KEY --env production
> ```
>
> Without it, production logs an error at each sign-up and adds nobody. No
> other environment needs one: without the key, previews, staging and local
> development talk to a mock instead, so their sign-ups never reach the real
> contact list. Setting the key on one — staging, say, to check the
> integration before launch — sends its sign-ups to the real service, so to
> the real list, until the secret is deleted again:
>
> ```sh
> npx wrangler secret put SQUARESPACE_API_KEY --env staging
> npx wrangler secret delete SQUARESPACE_API_KEY --env staging
> ```
>
> Contacts made meanwhile stay in Squarespace until deleted there. A stored
> contact id from the other side of a switch is one the service doesn't know;
> the next sync of that person makes or adopts a contact afresh.

> **The `SESSION` KV binding is not ours.** `@astrojs/cloudflare` enables Astro
> sessions and injects a `SESSION` KV binding at build time — you will see it in
> every deploy's binding list. This app does not use Astro's session API; logins
> are D1-backed (`packages/accounts/src/auth/session.ts`). Wrangler provisions the namespace
> during the first deploy, which is why the API token below needs KV access.

## 1. Cloudflare

- The **zone for the root domain must already exist** on the account —
  `sortitionusa.dev` for staging, `sortitionusa.org` for production. Staging is
  a separate zone, not a subdomain of production, so their route patterns cannot
  overlap.
- Note the **Account ID** from the dashboard sidebar.
- Create an **API token** (My Profile → API Tokens → Create Token → Custom).
  All six permissions are required; the two zone-scoped ones are easy to miss
  and are what fail a first deploy, because both environments declare `routes`:

  | Scope   | Permission              | Needed for                                 |
  | ------- | ----------------------- | ------------------------------------------ |
  | Account | Workers Scripts:Edit    | `wrangler deploy`                          |
  | Account | D1:Edit                 | create the database, migrations, seeding   |
  | Account | Workers R2 Storage:Edit | create the media bucket                    |
  | Account | Workers KV Storage:Edit | provision the injected `SESSION` namespace |
  | Zone    | Zone:Read               | resolve `zone_name` to a zone id           |
  | Zone    | Workers Routes:Edit     | bind `*.<root domain>/*` to the Worker     |

  Scope the zone permissions to the environment's zone, and the account
  permissions to the account that holds it.

DNS records are step 5 — they cannot be added until the Worker exists.

## 2. Resend

Each environment sends from its own domain, so **each one needs verifying
separately**. Staging deliberately does not send as `sortitionusa.org`, so its
test traffic cannot affect the production domain's sending reputation.

- Verify the environment's root domain as a sending domain and add the
  DKIM/SPF records Resend gives you.
- **Publish a DMARC record too.** Resend's verification covers DKIM and the
  return-path SPF; it does not ask for DMARC, and without one a message that
  passes both still reads as unauthenticated to Gmail and Outlook, which is
  enough on its own to land a login link in spam. DKIM signs as the From
  domain, so the record passes from the moment it exists:

  ```
  _dmarc.<root domain>.  TXT  "v=DMARC1; p=none; rua=mailto:<inbox>"
  ```

  Start at `p=none`, read the aggregate reports, then move to `p=quarantine`.
  A `rua` address on a _different_ domain needs that domain's permission, or
  the reports are discarded — for `rua=mailto:dmarc@sortitionusa.org` on
  `sortitionusa.dev`, add
  `sortitionusa.dev._report._dmarc.sortitionusa.org. TXT "v=DMARC1"`.

- **Turn off click and open tracking** for the domain in Resend. Tracking
  rewrites every link to a Resend-owned host, so the URL a recipient sees no
  longer matches the sender's domain — the shape filters treat as phishing,
  and pointless here: nobody is measuring engagement on a login link.
- `RESEND_FROM_EMAIL` in that environment's `vars` must be an address **on the
  verified domain** — `no-reply@sortitionusa.dev` for staging,
  `no-reply@sortitionusa.org` for production. `sendEmail` throws on a non-2xx
  from Resend, so a mismatch surfaces as an error on the magic-link request
  rather than a silently unsent email. Magic links are the only way to log in,
  so this is worth getting right before the first login attempt.
- `RESEND_FROM_NAME` is the display name beside it, and names the environment:
  `Sortition USA (staging)` vs `Sortition USA`. A staging login link that looks
  identical to a production one is the kind of thing someone acts on once.
- `RESEND_REPLY_TO_EMAIL` is optional. The From address is a no-reply on a
  domain that need not accept mail, so a reply to it bounces; where an
  environment has a mailbox someone reads, point replies there instead.
  Staging sets it to `operations@sortitionusa.dev`, which is only honest once
  `sortitionusa.dev` publishes an MX and that mailbox is monitored — until
  then a reply invites a bounce rather than no reply at all. Production sets
  nothing yet.
- Give the From domain an apex `A`/`AAAA` and an `MX`. A sending domain that
  resolves to nothing and accepts no mail is a cheap negative signal, and
  `sortitionusa.dev` has neither today — the `MX` is also what the staging
  reply-to above depends on.
- Create an API key for the next step.

## 3. GitHub

- **Environments** (Settings → Environments), named exactly
  `chapters-staging` and `chapters-production` — the workflows
  reference those names, prefixed because Environments belong to the whole
  repository. Add required reviewers to `chapters-production` if deploys
  should be gated.
- **The database's Environments**, `database-staging` and `database-production`
  (and `database-preview`, below), which the shared database's deploy,
  bootstrap, reset and restore run under
  ([packages/database/README.md](../../../packages/database/README.md)). Gate
  `database-production` as you gate `chapters-production`: a production restore
  runs under it alone.
  Each needs a `CLOUDFLARE_API_TOKEN` with Account → D1:Edit and Workers R2
  Storage:Edit (the people-media bucket, and production's backups), and the `CLOUDFLARE_ACCOUNT_ID`
  variable. A production deploy waits on both Environments' protection rules,
  so required reviewers on both means approving twice.
- **Secrets**, either at repository level or per Environment. Per Environment is
  the right choice if the two live in different Cloudflare accounts, or if you
  want the production token unavailable to staging runs.

  | Secret                 | Value                                                 |
  | ---------------------- | ----------------------------------------------------- |
  | `CLOUDFLARE_API_TOKEN` | from step 1                                           |
  | `RESEND_API_KEY`       | from step 2                                           |
  | `ADMIN_EMAIL`          | the address bootstrap seeds as the first global admin |

  `ADMIN_EMAIL` is a secret rather than a workflow input because a public
  repository's runs show their inputs, and their logs, to anyone. GitHub masks
  a secret in both.

- **Variables** (Settings → Secrets and variables → Actions → _Variables_), same
  choice of repository level or per Environment.

  | Variable                | Value       |
  | ----------------------- | ----------- |
  | `CLOUDFLARE_ACCOUNT_ID` | from step 1 |

  The account id is a variable rather than a secret deliberately: it is an
  identifier that appears in dashboard URLs and grants nothing on its own, and
  as a secret GitHub masks it as `***` in exactly the wrangler output you need
  when a deploy fails. If both environments share one Cloudflare account the
  value is identical for both, so repository level is the simpler home.

  A repository-level value and an Environment one of the same name both
  resolve, with the Environment winning — so when moving one, delete the copy
  you are moving away from rather than leaving it behind to be picked up later.

- **Branch `env/production`**, off `main`. Pushes to it deploy production.

## 4. Run the bootstrap workflow

Actions → **Bootstrap environment** → Run workflow. Pick the environment and
retype its name to confirm. The first global admin is the `ADMIN_EMAIL` secret
on `chapters-<environment>`, which the run checks before creating anything.

It creates the shared D1 database and applies the migrations (the database's
part, under the `database-<environment>` GitHub Environment), then this
project's part under `chapters-<environment>`: it creates the R2 bucket, deploys
the Worker, stores `RESEND_API_KEY` as a Worker secret, and seeds the admin user
and role for the `ADMIN_EMAIL` secret — nothing in the UI can create a global
admin from an empty database.

It only ever adds: each part is created only if it is missing, and nothing that
exists is modified, so running it again is safe and finishes a run that died
partway. See [workflows.md](workflows.md#bootstrap-only-ever-adds).

**Then commit the `database_id` it prints** into that environment's
`d1_databases[0].database_id`, in both `packages/database/wrangler.jsonc` — the
database is shared, and that file is the record of which one each environment
uses — and this project's `wrangler.jsonc`, which `tests/unit/database.spec.ts`
holds to it. The run patches only its own checkout; every later deploy reads the
committed file and refuses to run while the placeholder is still there.

## 5. DNS

The Worker route covers the whole wildcard, but a hostname with no DNS record
does not resolve. Add a **proxied** record (CNAME or AAAA) in the environment's
zone for:

- `accounts.<root domain>` — the accounts host, where everyone signs in
- one per chapter subdomain, e.g. `dc.<root domain>`

Then log in at `https://accounts.<root domain>` as the admin you seeded, and add
chapters on the global admin's Chapters page (`/admin/chapters` on the main
website). Adding a chapter is always two steps: create
it in the UI, then add its DNS record. No redeploy is needed for a new chapter.

## Branch previews

`preview` is not a deployment in the sense the other two are: nothing is ever
promoted there, so the Worker it names has no routes and serves no traffic of
its own. CI uploads a _version_ per pull request, and each one is reachable at
its own set of hostnames. How that works — and why it needs a second Worker —
is [preview/README.md](../preview/README.md).

A preview's links to the main website go to the same branch's website preview,
`https://<alias>--www.sortitionusa-previews.dev`, which the same router serves
(preview/README.md, "The main website"): the pull request workflow writes the
branch's prefix into `WEBSITE_ORIGIN` with the rest.
`website-pull-request.yml` uploads that preview only for a branch that changes
something the website builds from, so on any other branch those links 404.

Setting it up, once, in this order — the later steps need what the earlier
ones create:

1. **A zone of its own**, `sortitionusa-previews.dev` — the domain has to be
   added to Cloudflare as a site and its nameservers pointed there, not merely
   registered — with a **proxied wildcard** `*` DNS record. One record covers
   every branch and every chapter, because a preview's tenants sit one label
   deep rather than nested under the branch, which is also what keeps them
   inside Universal SSL.

2. **Enable the account's workers.dev subdomain** and note it. The preview
   environment is the one place `preview_urls` is on, because a version's alias
   URL is the only way the router can reach it.

3. **A GitHub Environment named `chapters-preview`**, holding its own
   `CLOUDFLARE_API_TOKEN`, `RESEND_API_KEY` and `ADMIN_EMAIL` (the global
   admin "Reset preview data" seeds). Environment secrets do not
   inherit: a job that declares `environment: chapters-preview` sees repository-level
   secrets and that environment's, and nothing another environment holds — so
   a token that lives on `chapters-staging` is invisible here. Same for the
   `CLOUDFLARE_ACCOUNT_ID` variable.

   The token needs **four** of the six permissions in step 1, and neither
   zone-scoped one: this environment declares no `routes`, so nothing it runs
   touches the previews zone. Account → Workers Scripts:Edit (`deploy`,
   `versions upload`, `secret put`), D1:Edit (seeding the fixtures and admin),
   Workers R2 Storage:Edit (create the bucket), Workers KV Storage:Edit (the
   `SESSION` namespace the adapter injects, provisioned on the first deploy).

   The shared database is created, migrated, reset and restored by jobs under
   its own `database-preview` Environment, which needs a token with Account →
   D1:Edit and Workers R2 Storage:Edit too.

   The router is the part that needs the zone, and it is deployed by hand
   rather than by CI — from a `wrangler login`, or a token with Zone:Read and
   Workers Routes:Edit on `sortitionusa-previews.dev`.

4. **Bootstrap the environment**, and commit the `database_id` it prints, as
   for any other environment. Its one deploy is what creates the Worker, which
   both `wrangler secret put` and `versions upload` need to aim at; having no
   routes, what it publishes serves nothing.

5. **Deploy the router** and give it the shared secret. Set
   `PREVIEW_WORKERS_SUBDOMAIN` in its config to the subdomain from step 2
   first.

   ```bash
   npx wrangler deploy --config preview/router/wrangler.jsonc
   printf '%s' "$SECRET" | npx wrangler secret put PREVIEW_SHARED_SECRET --config preview/router/wrangler.jsonc
   ```

6. **The same secret on the app's preview Worker**, which is what makes it
   believe a forwarded hostname. After step 4, because that is when there is a
   Worker to put it on. `versions secret put`, because once a branch has
   uploaded, the latest version is that preview rather than the deployed one,
   and `secret put` refuses; previews uploaded later take their secrets from
   the latest version:

   ```bash
   printf '%s' "$SECRET" | npx wrangler versions secret put PREVIEW_SHARED_SECRET --env preview
   ```

A pull request from a fork gets no preview: it needs the Cloudflare token,
which GitHub withholds from a fork's run.

### When a preview goes away

A preview is an uploaded Worker version wearing an alias, and the alias is an
annotation on that version — so deleting the version is what takes the hostname
away. There is no wrangler command for it (as of 4.132 `wrangler versions`
offers deploy, list, upload, view and the secret subcommands, and
`versions secret delete` deletes a secret, not a version), so
`packages/astro/preview/cleanup.mjs` calls the REST API, whose shape is taken
from the client wrangler itself bundles.

Two things drive it:

- **Tear down a branch preview** runs when a pull request closes and deletes
  that branch's versions.
- **Sweep abandoned previews** runs weekly and deletes every preview with no
  open pull request behind it. Closing is not the only way a preview stops
  being wanted: a branch deleted without closing its pull request emits no
  event at all, and neither does a run that failed while the repository was
  misconfigured. The sweep asks the opposite question — what is open is what
  survives — so nothing depends on an event having arrived.

Neither touches a version without an alias. Those are the Worker's ordinary
deploy history, including whatever is currently live.

Neither touches the Worker's newest version either, because the API refuses to
delete it. A pull request closed while its preview is the newest upload keeps
that preview's hostname working until another branch uploads and the next
sweep runs.

Nothing else needs cleaning up: the database and the bucket are shared with
every other preview, and the environment has no routes. Preview _data_ is a
separate concern, below.

### The shared database

Every branch reads one D1, and so does every website preview, which migrates it
too. A migration on any branch therefore lands for every
other open preview at once, and stays after that branch is abandoned, so treat
one as a shared event rather than a private change.

To undo one change — a branch's migration, a reset run by mistake — run
`npm run db:events` in `packages/database` and pick the moment before it; see
[workflows.md](workflows.md#undoing-a-database-change).

**Reset preview data** (Actions → Run workflow) is the way back to a clean
slate: it drops every table, replays the migrations as they stand on the ref
you run it from, reseeds the fixtures the browser suite uses, and grants one
email address the global admin role so there is a way in. It only ever touches
`preview`; see
[packages/database/README.md](../../../packages/database/README.md#resetting-the-preview-data).

The alternative is a database per branch, which costs one of the ten a free
Cloudflare account gets and needs the `database_id` patched per upload.

## Adding a third environment

The workflows take the environment name as an input and derive everything else
from `wrangler.jsonc`, so a new environment is mostly a config change:

1. Add an `env.<name>` block to `wrangler.jsonc`. `vars`, `d1_databases` and
   `r2_buckets` are non-inheritable in Wrangler and must be restated in full;
   `assets`, `compatibility_date` and `compatibility_flags` are inherited.
   Use a `database_id` placeholder of exactly
   `REPLACE_WITH_<NAME>_D1_DATABASE_ID`, uppercased — the bootstrap and deploy
   workflows construct that string from the environment name to detect an
   unconfigured environment. Add the same `d1_databases` entry to
   `packages/database/wrangler.jsonc`.
2. Add `<name>` to the `environment` choices in
   `.github/workflows/bootstrap-environment.yml`, and to the `config` job's
   matrix in `.github/workflows/_chapters-validate.yml` so PRs check its config too.
3. Add a deploy workflow modelled on `deploy-staging.yml` if it should deploy
   automatically: the database first, then this project.
4. Create the matching GitHub Environments, `chapters-<name>` and
   `database-<name>`, then work
   through steps 1–5 above.

## Local development

No Cloudflare account needed — D1 and R2 are emulated by Miniflare.

```bash
nvm use                            # Node from .nvmrc
npm install
npm run db:migrate:local           # applies migrations to the local database (packages/database)
npm run media:seed:local           # the leadership photos 0025 gives linked accounts
npm run dev                        # astro dev with real bindings via Miniflare
npm run dev:all                    # and the website's beside it, signing in across both
```

`npm run preview` builds and serves through `wrangler dev`, which is closer to
production. For the end-to-end suite you also need a browser:

```bash
npx playwright install chromium
npm run test:e2e
```

Locally the root domain is `sortitionusa.localhost`, so
`dc.sortitionusa.localhost:4321` is the `dc` chapter, and every site shares a
cookie domain, as deployed (packages/database's README, "Locally"). Off it,
routing falls back to the leftmost hostname label: `dc.localhost:4321` is the
`dc` chapter too, but can't sign in across hosts. The e2e suite instead sends an
`X-Dev-Chapter-Slug` header, gated behind `ENABLE_DEV_TENANT_HEADER`, which is
not set in `wrangler.jsonc` and so is inert in every deployed environment.

`npm run ci` runs what CI runs: lint, typecheck, unit, integration, build.

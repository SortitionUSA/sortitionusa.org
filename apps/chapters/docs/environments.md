# Setting up an environment

Everything needed to stand up a deployment of this app, in order. Steps 1–3
are manual account setup, step 4 is a workflow, step 5 is DNS. How the
workflows fit together is [Workflows](#workflows), below.

## What an environment is

Three are defined, in the `env` block of `wrangler.jsonc`:

|            | Worker             | D1                 | R2                       | Root domain                 |
| ---------- | ------------------ | ------------------ | ------------------------ | --------------------------- |
| preview    | `chapters-preview` | `database-preview` | `chapters-media-preview` | `sortitionusa-previews.dev` |
| staging    | `chapters-staging` | `database-staging` | `chapters-media-staging` | `sortitionusa.dev`          |
| production | `chapters`         | `database`         | `chapters-media`         | `sortitionusa.org`          |

The top level of `wrangler.jsonc` is the local environment, for `npm run dev`,
`npm run preview` and the test suites, and deploys nothing.

Each deployed Worker resolves these at runtime:

| Name                      | Kind       | Set by                                                         |
| ------------------------- | ---------- | -------------------------------------------------------------- |
| `DB`                      | D1 binding | `wrangler.jsonc`; database created in step 4                   |
| `CHAPTER_MEDIA`           | R2 binding | `wrangler.jsonc`; bucket created in step 4                     |
| `PEOPLE_MEDIA`            | R2 binding | `wrangler.jsonc`, restating packages/database's bucket         |
| `ASSETS`                  | Assets     | `wrangler.jsonc`, served from `dist/client`                    |
| `DEPLOYMENT`              | var        | `wrangler.jsonc`; the environment's name                       |
| `ROOT_DOMAIN`             | var        | `wrangler.jsonc`                                               |
| `GLOBAL_ADMIN_SUBDOMAIN`  | var        | `wrangler.jsonc` (`accounts`)                                  |
| `WEBSITE_ORIGIN`          | var        | `wrangler.jsonc`; where the main website is                    |
| `RESEND_FROM_EMAIL`       | var        | `wrangler.jsonc`                                               |
| `RESEND_FROM_NAME`        | var        | `wrangler.jsonc`; names the environment                        |
| `RESEND_REPLY_TO_EMAIL`   | var        | optional; set in staging only                                  |
| `RESEND_API_KEY`          | secret     | by hand, once bootstrap has made the Worker; see step 4        |
| `WIKI_ORIGIN`             | var        | `wrangler.jsonc`, staging only until production has a wiki     |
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
> sign-up to the Squarespace site's contacts ([auth.md](auth.md#signing-up)),
> with an API key made in Squarespace's Developer API Keys settings with the
> Contacts permission:
>
> ```sh
> npx wrangler secret put SQUARESPACE_API_KEY --env production
> ```
>
> Without it, production logs an error at each sign-up and adds nobody. Every
> other environment without the key talks to a mock, so its sign-ups never
> reach the real list. Setting the key on one — staging, to check the
> integration — sends its sign-ups to the real list until the secret is
> deleted again; contacts made meanwhile stay in Squarespace until deleted
> there:
>
> ```sh
> npx wrangler secret delete SQUARESPACE_API_KEY --env staging
> ```

## 1. Cloudflare

- The **zone for the root domain must already exist** on the account —
  `sortitionusa.dev` for staging, `sortitionusa.org` for production. Staging is
  a separate zone from production, not a subdomain of it, so their route
  patterns cannot overlap.
- **Turn on image transformations** for the zone (Images → Transformations →
  enable for the zone). Every portrait loads its photo through
  `/cdn-cgi/image/` (architecture.md, "Account photos"); on a zone without
  them, that path reaches the Worker and every photo is broken.
- Note the **Account ID** from the dashboard sidebar.
- Create an **API token** (My Profile → API Tokens → Create Token → Custom)
  with all five permissions. The two zone-scoped ones are easy to miss, and
  are what fail a first deploy, because staging and production declare
  `routes`:

  | Scope   | Permission              | Needed for                             |
  | ------- | ----------------------- | -------------------------------------- |
  | Account | Workers Scripts:Edit    | `wrangler deploy`, secrets             |
  | Account | D1:Edit                 | seeding the first global admins        |
  | Account | Workers R2 Storage:Edit | create the media bucket                |
  | Zone    | Zone:Read               | resolve `zone_name` to a zone id       |
  | Zone    | Workers Routes:Edit     | bind `*.<root domain>/*` to the Worker |

  Scope the zone permissions to the environment's zone, and the account
  permissions to the account that holds it.

## 2. Resend

Each environment sends from its own domain, so **each one is verified
separately**. Staging and previews deliberately don't send as production's
domain, so their test traffic cannot affect its sending reputation.

- Verify the environment's root domain as a sending domain and add the
  DKIM/SPF records Resend gives you.
- **Publish a DMARC record too.** Resend doesn't ask for one, and without it a
  message that passes DKIM and SPF still reads as unauthenticated to Gmail and
  Outlook — enough on its own to land a login link in spam:

  ```
  _dmarc.<root domain>.  TXT  "v=DMARC1; p=none; rua=mailto:<inbox>"
  ```

  Start at `p=none`, read the aggregate reports, then move to `p=quarantine`.
  A `rua` address on a _different_ domain needs that domain's permission, or
  the reports are discarded — for `rua=mailto:dmarc@sortitionusa.org` on
  `sortitionusa.dev`, add
  `sortitionusa.dev._report._dmarc.sortitionusa.org. TXT "v=DMARC1"`.

- **Turn off click and open tracking** for the domain. Tracking rewrites every
  link to a Resend-owned host, so the URL a recipient sees no longer matches
  the sender's domain — the shape filters treat as phishing.
- `RESEND_FROM_EMAIL` must be an address **on the verified domain**
  (`no-reply@sortitionusa.org` in production). `sendEmail` throws on a non-2xx from Resend, so a mismatch surfaces as an
  error on the magic-link request rather than a silently unsent email — and
  magic links are the only way to log in.
- `RESEND_FROM_NAME` names the environment (`Sortition USA (staging)`): a
  staging login link that looks identical to a production one is the kind of
  thing someone acts on once.
- `RESEND_REPLY_TO_EMAIL` points replies at a mailbox someone reads, since the
  From address is a no-reply. Staging's, `operations@sortitionusa.dev`, only
  works once `sortitionusa.dev` publishes an `MX` and the mailbox is monitored;
  a reply-to that bounces is worse than none.
- Give the From domain an apex `A`/`AAAA` and an `MX`: a sending domain that
  resolves to nothing and accepts no mail is a cheap negative signal.
- Create an API key, for step 4.

## 3. GitHub

- **Environments** (Settings → Environments), named exactly as the workflows
  reference them — prefixed, because Environments belong to the whole
  repository:
  - `chapters-<environment>`, for this project's deploy and bootstrap;
  - `database-<environment>`, for the shared database's deploy, bootstrap,
    reset and restore
    ([packages/database/README.md](../../../packages/database/README.md#deploying)
    says what its token needs), and `database-production-backup` for
    production's scheduled backups
    ([the same README](../../../packages/database/README.md#scheduled-backups));
  - `website-<environment>`, for the website (apps/website/README.md).

  A production deploy waits on the protection rules of all three, so required
  reviewers on each means approving three times. Gate `database-production` at
  least: a production restore runs under it alone.

- **Secrets** on `chapters-<environment>`. Environment secrets don't inherit:
  a job sees repository-level secrets and its own Environment's, nothing
  another Environment holds. Keeping the tokens per Environment is what keeps
  production's out of staging and preview runs.

  | Secret                 | Value                                                                         |
  | ---------------------- | ----------------------------------------------------------------------------- |
  | `CLOUDFLARE_API_TOKEN` | from step 1                                                                   |
  | `ADMIN_EMAIL`          | the addresses bootstrap seeds as the first global admins, separated by commas |

  `ADMIN_EMAIL` is a secret rather than a workflow input because a public
  repository's runs show their inputs, and their logs, to anyone. GitHub masks
  a secret in both, though only as a whole, so `.github/actions/global-admins`,
  which reads it, masks each address too. An address added later reaches only an
  environment with no global admin, or preview and staging at their next reset;
  anywhere else, a global admin adds them.

- **Variable** `CLOUDFLARE_ACCOUNT_ID` (Settings → Secrets and variables →
  Actions → _Variables_). At repository level it serves every Environment
  that doesn't set its own; production is in a Cloudflare account of its own,
  so each production Environment — `database-production-backup` included —
  sets production's. A variable rather than a secret deliberately: it grants
  nothing on its own, and as a secret GitHub masks it as `***` in exactly the
  wrangler output you need when a deploy fails.

- **Branch `env/production`**, off `main`. Pushes to it deploy production.

## 4. Run the bootstrap workflow

Actions → **Bootstrap environment** → Run workflow. Pick the environment and
retype its name to confirm. It creates and migrates the shared database, then
this project's R2 bucket and Worker, and seeds the `ADMIN_EMAIL` secret's
addresses as the first global admins — nothing in the UI can create one from an
empty database. It only ever adds, so running it again is safe; see
[Bootstrap only ever adds](#bootstrap-only-ever-adds).

**Then commit the `database_id` it prints** into that environment's
`d1_databases` entry in `packages/database/wrangler.jsonc` and in each project
that binds the database — this one's `wrangler.jsonc` and the website's. The
run patches only its own checkout, and every deploy refuses to run while the
placeholder is still there.

**Then give the Worker its Resend key**, the one from step 2. It goes on the
Worker alone, never into GitHub, and can only go on once the run above has
created the Worker. From `apps/chapters`:

```sh
npx wrangler secret put RESEND_API_KEY --env staging
```

Until it is there, every magic link fails to send — the error is logged and
the person sees the usual "check your email" — so nobody can sign in. Rotating
it is the same command.

## 5. DNS

The Worker route covers the whole wildcard, but a hostname with no DNS record
does not resolve. Add two **proxied** records in the environment's zone:

- a wildcard, `*`, for the accounts host (`accounts.<root domain>`) and every
  chapter subdomain at once: an AAAA record of `100::`, the discard prefix,
  since the Worker answers and nothing is ever sent to the address
- the bare root domain, which the website serves (apps/website/README.md), and
  which a wildcard never covers

Both must be proxied: a DNS-only record hands browsers the address itself, and
they time out. A name with a record of its own is answered by that record, not
the wildcard, so `www`, which bootstrap adds with its redirect, and the mail
records Resend asks for are unaffected. A subdomain that is not a chapter
reaches the Worker too, which answers it with a 404.

Then log in at `https://accounts.<root domain>` as the admin you seeded, and
add chapters on the main website's `/admin/chapters`. With the wildcard, a new
chapter is live once it is created there, with no DNS change or redeploy.

## Branch previews

`preview` is never promoted to: the Worker it names has no routes and serves
no traffic of its own. CI uploads a _version_ per pull request, each reachable
at its own set of hostnames — how, and why it needs a second Worker, is
[preview/README.md](../preview/README.md). A preview's links to the main
website go to the same branch's website preview, which exists only if the
branch changes something the website builds from; otherwise those links 404.

Setting it up, once, in this order:

1. **A zone of its own**, `sortitionusa-previews.dev` — added to Cloudflare as
   a site with its nameservers pointed there — with a **proxied wildcard** `*`
   DNS record. One record covers every branch and every chapter, because a
   preview's tenants sit one label deep, which also keeps them inside
   Universal SSL. Verify it in Resend as in step 2, and turn on image
   transformations for it as in step 1.

2. **Enable the account's workers.dev subdomain** and note it. A version's
   alias URL there is the only way the router can reach it, which is why the
   preview environment alone turns `preview_urls` on.

3. **A GitHub Environment named `chapters-preview`**, holding its own
   `CLOUDFLARE_API_TOKEN` and `ADMIN_EMAIL` (the global admins "Reset preview
   data" seeds), and the `CLOUDFLARE_ACCOUNT_ID` variable unless it is at
   repository level. The token needs only the three
   account permissions of step 1: this environment declares no `routes`, so
   nothing it runs touches the zone. `database-preview` needs its own token
   too, as for any environment.

   The router is deployed by hand rather than by CI — from `wrangler login`,
   or a token with Zone:Read and Workers Routes:Edit on
   `sortitionusa-previews.dev`.

4. **Bootstrap the environment**, and commit the `database_id` it prints. Its
   one deploy is what creates the Worker, which both `wrangler secret put` and
   `versions upload` need to aim at. Then give it the Resend key, as for any
   environment, but with `versions secret put` for the reason step 6 gives:

   ```bash
   npx wrangler versions secret put RESEND_API_KEY --env preview
   ```

5. **Deploy the router** and give it a shared secret, after setting
   `PREVIEW_WORKERS_SUBDOMAIN` in its config to the subdomain from step 2:

   ```bash
   npx wrangler deploy --config preview/router/wrangler.jsonc
   printf '%s' "$SECRET" | npx wrangler secret put PREVIEW_SHARED_SECRET --config preview/router/wrangler.jsonc
   ```

6. **The same secret on the app's preview Worker**, which is what makes it
   believe a forwarded hostname. `versions secret put`, because once a branch
   has uploaded, the latest version is that preview rather than the deployed
   one, and `secret put` refuses; later uploads carry it forward:

   ```bash
   printf '%s' "$SECRET" | npx wrangler versions secret put PREVIEW_SHARED_SECRET --env preview
   ```

A pull request from a fork gets no preview: it needs the Cloudflare token,
which GitHub withholds from a fork's run.

### Previews are uploads, not deploys

The preview job in `chapters-pull-request.yml` runs `wrangler versions upload`,
which never changes what a deployed Worker serves — so it needs none of the
serialisation the deploys do, and a failed preview cannot affect anything. It
waits for validation, so a branch that fails CI never reaches the shared
preview database with its migrations; the `database` job then migrates that
database, as a deploy would. The per-PR concurrency group cancels superseded
runs, and the teardown joins it so a close waits for the run to finish.

### When a preview goes away

A preview is an uploaded Worker version wearing an alias, and the alias is an
annotation on that version — so deleting the version is what takes the
hostname away. Wrangler has no command that deletes a version, so
`packages/astro/preview/cleanup.mjs` calls the REST API.

- **Tear down a branch preview** (`chapters-preview-teardown.yml`) runs when a
  pull request closes and deletes that branch's versions.
- **Sweep abandoned previews** (`chapters-preview-sweep.yml`) runs weekly and
  deletes every preview with no open pull request behind it. A branch deleted
  without closing its pull request emits no event, and neither does a run that
  failed; the sweep keeps only what is open, so nothing depends on an event
  having arrived.

Neither touches a version without an alias — the Worker's ordinary deploy
history, including whatever is live — nor the newest version, which the API
refuses to delete. So a pull request closed while its preview is the newest
upload keeps its hostname until another branch uploads and the next sweep
runs. The database and the bucket are shared, so there is nothing else to
clean up.

### The shared database

Every branch, and every website preview, reads and migrates one D1, so a
migration on any branch lands for every open preview at once and stays after
that branch is abandoned. Treat one as a shared event rather than a private
change. A database per branch would cost one of the ten a free Cloudflare
account gets, and a `database_id` patched per upload.

To undo one change — a branch's migration, a reset run by mistake — see
[packages/database/README.md](../../../packages/database/README.md#undoing-a-change).
**Reset preview data** (Actions → Run workflow) goes back to a clean slate
instead, reseeding the fixtures the browser suite uses and the global admins
([packages/database/README.md](../../../packages/database/README.md#resetting-preview-or-staging)).

## Adding an environment

The workflows take the environment name as an input and derive everything else
from `wrangler.jsonc`, so a new environment is mostly config:

1. Add an `env.<name>` block to `wrangler.jsonc`, restating `vars`,
   `d1_databases` and `r2_buckets` in full (Wrangler doesn't inherit them).
   Use a `database_id` placeholder of exactly
   `REPLACE_WITH_<NAME>_D1_DATABASE_ID`, uppercased: the deploy workflows build
   that string from the environment name to detect an unconfigured
   environment. Add the same entries to `packages/database/wrangler.jsonc`, and
   to the website's config.
2. Add `<name>` to the `environment` choices in
   `.github/workflows/bootstrap-environment.yml`, and to the `config` job's
   matrix in `.github/workflows/_chapters-validate.yml` so pull requests check
   its config too.
3. Add a deploy workflow modelled on `deploy-staging.yml` if it should deploy
   automatically.
4. Create its GitHub Environments, then work through steps 1–5 above.

## Workflows

| File                            | Trigger         | What it does                                                               |
| ------------------------------- | --------------- | -------------------------------------------------------------------------- |
| `chapters-pull-request.yml`     | any PR          | Validates the branch, then uploads its preview. Forks get validation only. |
| `chapters-preview-teardown.yml` | PR closed       | Deletes the versions wearing that branch's preview alias.                  |
| `chapters-preview-sweep.yml`    | weekly / manual | Deletes every preview with no open pull request behind it.                 |
| `_chapters-validate.yml`        | called          | Shared validation.                                                         |
| `_chapters-deploy.yml`          | called          | Shared build → deploy.                                                     |
| `_chapters-bootstrap.yml`       | called          | This project's part of bootstrapping an environment.                       |
| `_chapters-seed-preview.yml`    | called          | This project's part of resetting the preview data.                         |
| `_chapters-empty-media.yml`     | called          | Empties this project's media bucket, for the staging reset.                |

The deploys, bootstrap and the resets act on a whole environment,
so they are the repository's rather than this project's
([.github/workflows/README.md](../../../.github/workflows/README.md#per-environment)):
the database does its part first, then each project its own.

### How the environment is selected

`@astrojs/cloudflare` resolves the wrangler environment at **build** time,
flattening `wrangler.jsonc` into `dist/server/wrangler.json` and pointing
wrangler at it via `.wrangler/deploy/config.json`. So the workflows select the
environment with `CLOUDFLARE_ENV` on the build, not with a flag on the deploy.

The `--env` still passed to `wrangler deploy` is an assertion, not a selector:
wrangler aborts if it disagrees with the environment the bundle was built for,
which is what stops a staging build from reaching production. For the same
reason there is no bare `npm run deploy`, only `deploy:staging` and
`deploy:production`.

### Bootstrap only ever adds

This project's part, `_chapters-bootstrap.yml`, runs once the database's has
([packages/database/README.md](../../../packages/database/README.md#bootstrapping-an-environment)):
it creates the R2 bucket if there is none, deploys the Worker only if it
doesn't exist, and seeds global admins only into an environment with no
global admin at all — so a re-run never restores one revoked through the UI. It
doesn't store `RESEND_API_KEY`: that key lives on the Worker alone, put there by
hand ([step 4](#4-run-the-bootstrap-workflow)).

## Local development

No Cloudflare account needed — D1 and R2 are emulated by Miniflare.

```bash
nvm use                            # Node from .nvmrc
npm install
npm run db:migrate:local           # applies packages/database's migrations locally
npm run media:seed:local           # the people's photos, for linked accounts
npm run dev                        # astro dev with real bindings via Miniflare
npm run dev:all                    # and the website's beside it, signing in across both
```

`npm run preview` builds and serves through `wrangler dev`, which is closer to
deployed. For the end-to-end suite you also need a browser:

```bash
npx playwright install chromium
npm run test:e2e
```

Locally the root domain is `sortitionusa.localhost`, so
`dc.sortitionusa.localhost:4321` is the `dc` chapter, and every site shares a
cookie domain, as deployed (packages/database's README, "Locally"). Off it,
routing falls back to the leftmost hostname label: `dc.localhost:4321` is the
`dc` chapter too, but can't sign in across hosts. The e2e suite gives every
tenant a real hostname of its own
([testing.md](testing.md#every-tenant-has-a-real-hostname-over-https)).

`npm run ci` runs what CI runs: lint, typecheck, unit, integration, build.

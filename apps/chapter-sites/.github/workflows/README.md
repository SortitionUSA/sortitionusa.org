# Workflows

| File                        | Trigger                         | What it does                                                            |
| --------------------------- | ------------------------------- | ----------------------------------------------------------------------- |
| `pull-request.yml`          | PR into `main`/`env/production` | Validates the branch. No credentials, so fork PRs work.                 |
| `deploy-staging.yml`        | push to `main`                  | Validates, then deploys the `staging` environment.                      |
| `deploy-production.yml`     | push to `env/production`        | Validates, backs up D1, then deploys the `production` environment.      |
| `bootstrap-environment.yml` | manual                          | One-time setup of an environment: resources, first deploy, first admin. |
| `_validate.yml`             | called                          | **Internal.** Shared validation.                                        |
| `_deploy.yml`               | called                          | **Internal.** Shared build → migrate → deploy.                          |

Files prefixed with `_` are reusable workflows invoked with `uses:` by the
workflows above. They have no triggers of their own and are not meant to be run
directly.

Promotion is a fast-forward: merge `main` into `env/production` (or open a PR
between them) and the production deploy runs off that push.

## Environment model

`wrangler.jsonc` defines two named environments. Each has its own Worker, D1
database, R2 bucket and `ROOT_DOMAIN`:

|            | Worker                        | D1                               | Root domain                |
| ---------- | ----------------------------- | -------------------------------- | -------------------------- |
| staging    | `local-chapter-sites-staging` | `local-chapter-sites-db-staging` | `staging.sortitionusa.org` |
| production | `local-chapter-sites`         | `local-chapter-sites-db`         | `sortitionusa.org`         |

The top level of `wrangler.jsonc` is neither of those — it is the local
environment used by `npm run dev`, `npm run preview`, the Vitest integration
pool and the Playwright suite. Its Worker is named `local-chapter-sites-dev` so
that a stray credentialed `wrangler deploy` with no `--env` cannot land on the
production Worker.

`@astrojs/cloudflare` resolves the environment at **build** time, flattening
`wrangler.jsonc` into `dist/server/wrangler.json` and pointing wrangler at it.
That is why the workflows select the environment with `CLOUDFLARE_ENV` on the
build rather than with a flag on the deploy — by deploy time the choice is
already in the bundle. The `--env` passed to `wrangler deploy` is an assertion:
wrangler aborts if it disagrees with the environment the bundle was built for.

Locally the same thing is `npm run deploy:staging` / `npm run deploy:production`.

## Repository setup

1. **Create two GitHub Environments**, named exactly `staging` and
   `production` (Settings → Environments). Add a required reviewer to
   `production` if you want deploys gated.

2. **Add these secrets**, either at repository level or on each Environment:

   | Secret                  | Used by            | Notes                                                                        |
   | ----------------------- | ------------------ | ---------------------------------------------------------------------------- |
   | `CLOUDFLARE_API_TOKEN`  | deploy + bootstrap | Needs Workers Scripts:Edit, D1:Edit, Workers R2 Storage:Edit on the account. |
   | `CLOUDFLARE_ACCOUNT_ID` | deploy + bootstrap |                                                                              |
   | `RESEND_API_KEY`        | bootstrap only     | Pushed to the Worker as a wrangler secret after the first deploy.            |

   Environment-scoped secrets are the better choice if staging and production
   live in different Cloudflare accounts.

3. **Create the `env/production` branch** off `main`.

## First-time setup of an environment

Run **Bootstrap environment** from the Actions tab, pick the environment, and
give it the email address of the first global admin. It creates the D1 database
and R2 bucket, applies the migrations, deploys, stores `RESEND_API_KEY` and
seeds the admin user and role.

It is strictly a first-time workflow. If the D1 database already exists it
aborts before creating, migrating or deploying anything, because an existing
database means the environment was already bootstrapped and the routine work
belongs to the deploy workflows — which gate on the GitHub Environment and back
production up first. That check runs before every other side effect, so an
aborted bootstrap changes nothing.

If a bootstrap dies partway — database created, deploy failed — do not re-run
it; it will now refuse. Commit the `database_id`, let the normal deploy workflow
migrate and deploy, then run the two bootstrap-only steps by hand (see the
comment at the top of `bootstrap-environment.yml`). Or, if the environment has
nothing in it worth keeping, delete the D1 database in the Cloudflare dashboard
and bootstrap again from scratch.

It prints the new D1 `database_id` in the job summary. **Commit that id** into
the matching `env.<name>.d1_databases[0].database_id` in `wrangler.jsonc`; the
bootstrap run patches only its own checkout, and later deploys refuse to run
while the placeholder is still there.

Two things have no CLI and stay manual: verifying the sending domain in Resend
(plus its DKIM/SPF records), and adding a proxied DNS record for
`local.<root domain>` and for each chapter subdomain. The Worker route in
`wrangler.jsonc` already covers the whole wildcard, but a hostname with no DNS
record does not resolve.

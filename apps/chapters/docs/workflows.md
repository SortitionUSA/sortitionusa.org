# Workflows

How CI/CD is wired. **To stand up a new environment, or to find out what
Cloudflare/Resend/GitHub setup is required, see
[environments.md](environments.md)** — this file only covers
the workflows themselves.

| File                            | Trigger                  | What it does                                                                                 |
| ------------------------------- | ------------------------ | -------------------------------------------------------------------------------------------- |
| `chapters-pull-request.yml`     | any PR                   | Validates the branch, then uploads its preview. Forks get validation only.                   |
| `deploy-staging.yml`            | push to `main`           | Validates, migrates the shared database, then deploys chapters and the website to `staging`. |
| `deploy-production.yml`         | push to `env/production` | Validates, backs up and migrates the database, then deploys both projects to `production`.   |
| `bootstrap-environment.yml`     | manual                   | One-time setup: creates and migrates the database, then sets this project up on it.          |
| `reset-preview-data.yml`        | manual                   | Drops and re-migrates the shared preview database, then reseeds this project's fixtures.     |
| `chapters-preview-teardown.yml` | PR closed                | Deletes the versions wearing that branch's preview alias.                                    |
| `chapters-preview-sweep.yml`    | weekly / manual          | Deletes every preview with no open pull request behind it.                                   |
| `_chapters-validate.yml`        | called                   | **Internal.** Shared validation.                                                             |
| `_chapters-deploy.yml`          | called                   | **Internal.** Shared build → deploy.                                                         |
| `_chapters-bootstrap.yml`       | called                   | **Internal.** This project's part of bootstrapping an environment.                           |
| `_chapters-seed-preview.yml`    | called                   | **Internal.** This project's part of resetting the preview data.                             |

The deploys, bootstrap and the preview data reset are the repository's, not this
project's ([.github/workflows/README.md](../../../.github/workflows/README.md)):
the database is shared, so each does its part — owned by `packages/database` —
before every project that reads it does its own. Restoring a database is the
database's alone (`database-restore.yml`). All of them are documented in
[packages/database/README.md](../../../packages/database/README.md).

Files prefixed with `_` are reusable workflows invoked with `uses:` by the
workflows above. They have no triggers of their own and are not meant to be run
directly.

Promotion is a fast-forward: merge `main` into `env/production` (or open a PR
between them) and the production deploy runs off that push.

## Previews are uploads, not deploys

The preview job in `chapters-pull-request.yml` runs `wrangler versions upload`, which
never changes what a deployed Worker serves — so it needs none of the
serialisation the deploys below do, and a failed preview cannot affect anything.
It waits for validation, so a branch that fails CI never reaches the shared
preview database with its migrations. The per-PR concurrency group cancels
superseded runs, since the alias would only be reassigned by the next push
anyway; the teardown joins that group so a close waits for the run to finish.

It shares one database with every other open preview, of every project, so the
`database` job migrates it first, as a deploy would; a restore or the preview
data reset is how that gets undone. See
[environments.md](environments.md#branch-previews).

## Undoing a database change

`npm run db:events` in `packages/database` lists the recent moments CI changed
an environment's database and offers to restore it to just before one; see
[its README](../../../packages/database/README.md#undoing-a-change). It rolls
back no Worker: on staging or production, deploy matching code if the schema
moves backwards.

## How the environment is selected

`@astrojs/cloudflare` resolves the wrangler environment at **build** time,
flattening `wrangler.jsonc` into `dist/server/wrangler.json` and pointing
wrangler at it via `.wrangler/deploy/config.json`. So the workflows select the
environment with `CLOUDFLARE_ENV` on the build, not with a flag on the deploy —
by deploy time the choice is already baked into the bundle.

The `--env` still passed to `wrangler deploy` is an assertion, not a selector:
wrangler aborts if it disagrees with the environment the bundle was built for,
which is what stops a staging build from reaching production.

Locally the equivalents are `npm run deploy:staging` and
`npm run deploy:production`. There is deliberately no bare `npm run deploy`.

## Ordering inside a deploy

The database deploys first, and this project after it, in one run holding one
`deploy-<environment>` group:
[packages/database/README.md](../../../packages/database/README.md) says why,
and what it means for writing a migration. Production's database deploy backs
the database up first; the same README says where to, and how to fetch one.

Deploys to one environment are serialised rather than cancelled — a run killed
between the migrations and the deploys after them would leave a migrated
database in front of the previous Workers.

## Bootstrap is strictly first-time

`bootstrap-environment.yml` aborts if the environment's D1 database already
exists, before creating anything; see
[packages/database/README.md](../../../packages/database/README.md#bootstrapping-an-environment).
This project's part, `_chapters-bootstrap.yml`, runs once the database is
created and migrated: it creates the R2 bucket (reusing one a failed run left),
deploys the Worker, stores `RESEND_API_KEY` and seeds the first global admin. A
run that fails there is recovered with **Re-run failed jobs**, which runs only
this part again against the database already created.

Re-running bootstrap is also not a no-op on permissions: seeding re-grants the
global admin role, so it would resurrect an admin revoked through the UI.

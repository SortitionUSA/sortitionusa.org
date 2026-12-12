# Workflows

How this project's CI/CD is wired. The Cloudflare, Resend and GitHub setup an
environment needs is [environments.md](environments.md).

| File                            | Trigger                  | What it does                                                                               |
| ------------------------------- | ------------------------ | ------------------------------------------------------------------------------------------ |
| `chapters-pull-request.yml`     | any PR                   | Validates the branch, then uploads its preview. Forks get validation only.                 |
| `deploy-staging.yml`            | push to `main`           | Validates, migrates the shared database, then deploys chapters and the website to staging. |
| `deploy-production.yml`         | push to `env/production` | The same for production, backing the database up before migrating it.                      |
| `bootstrap-environment.yml`     | manual                   | Adds whatever an environment lacks: the database, then each project; safe to re-run.       |
| `reset-preview-data.yml`        | manual                   | Drops and re-migrates the shared preview database, then reseeds this project's fixtures.   |
| `chapters-preview-teardown.yml` | PR closed                | Deletes the versions wearing that branch's preview alias.                                  |
| `chapters-preview-sweep.yml`    | weekly / manual          | Deletes every preview with no open pull request behind it.                                 |
| `_chapters-validate.yml`        | called                   | Shared validation.                                                                         |
| `_chapters-deploy.yml`          | called                   | Shared build → deploy.                                                                     |
| `_chapters-bootstrap.yml`       | called                   | This project's part of bootstrapping an environment.                                       |
| `_chapters-seed-preview.yml`    | called                   | This project's part of resetting the preview data.                                         |

The deploys, bootstrap and the preview data reset act on a whole environment,
so they are the repository's rather than this project's
([.github/workflows/README.md](../../../.github/workflows/README.md)): the
database does its part first, then each project its own. The database's side
of them, and restoring it, is
[packages/database/README.md](../../../packages/database/README.md).

Promotion is a fast-forward: merge `main` into `env/production` (or open a PR
between them) and the production deploy runs off that push.

## Previews are uploads, not deploys

The preview job in `chapters-pull-request.yml` runs `wrangler versions upload`,
which never changes what a deployed Worker serves — so it needs none of the
serialisation the deploys do, and a failed preview cannot affect anything. It
waits for validation, so a branch that fails CI never reaches the shared
preview database with its migrations; the `database` job then migrates that
database, as a deploy would. The per-PR concurrency group cancels superseded
runs, and the teardown joins it so a close waits for the run to finish. See
[environments.md](environments.md#branch-previews).

## How the environment is selected

`@astrojs/cloudflare` resolves the wrangler environment at **build** time,
flattening `wrangler.jsonc` into `dist/server/wrangler.json` and pointing
wrangler at it via `.wrangler/deploy/config.json`. So the workflows select the
environment with `CLOUDFLARE_ENV` on the build, not with a flag on the deploy.

The `--env` still passed to `wrangler deploy` is an assertion, not a selector:
wrangler aborts if it disagrees with the environment the bundle was built for,
which is what stops a staging build from reaching production. For the same
reason there is no bare `npm run deploy`, only `deploy:staging` and
`deploy:production`.

## Ordering inside a deploy

The database deploys first, and this project after it, in one run holding one
`deploy-<environment>` group;
[packages/database/README.md](../../../packages/database/README.md#deploying)
says why, and what it means for writing a migration. Deploys to one
environment are serialised rather than cancelled: a run killed between the
migrations and the deploys after them would leave a migrated database in front
of the previous Workers.

## Bootstrap only ever adds

`bootstrap-environment.yml` adds whatever of an environment is missing and
modifies nothing that exists; see
[packages/database/README.md](../../../packages/database/README.md#bootstrapping-an-environment).
This project's part, `_chapters-bootstrap.yml`, runs once the database's has:
it creates the R2 bucket if there is none, deploys the Worker only if it
doesn't exist, stores `RESEND_API_KEY` only if the Worker has none, and seeds a
global admin only into an environment with no global admin at all — so a
re-run never restores one revoked through the UI. A run that dies partway is
finished by running it again.

# Workflows

How CI/CD is wired. **To stand up a new environment, or to find out what
Cloudflare/Resend/GitHub setup is required, see
[environments.md](environments.md)** — this file only covers
the workflows themselves.

| File                                 | Trigger                  | What it does                                                               |
| ------------------------------------ | ------------------------ | -------------------------------------------------------------------------- |
| `chapters-pull-request.yml`          | any PR                   | Validates the branch, then uploads its preview. Forks get validation only. |
| `deploy-staging.yml`                 | push to `main`           | Validates, migrates the shared database, then deploys `staging`.           |
| `deploy-production.yml`              | push to `env/production` | Validates, backs up and migrates the database, then deploys `production`.  |
| `chapters-preview-teardown.yml`      | PR closed                | Deletes the versions wearing that branch's preview alias.                  |
| `chapters-preview-sweep.yml`         | weekly / manual          | Deletes every preview with no open pull request behind it.                 |
| `chapters-reset-preview-data.yml`    | manual                   | Drops, re-migrates and reseeds the shared preview database.                |
| `chapters-restore-database.yml`      | manual / `db:events`     | Rewinds one environment's D1 to a moment in the last 30 days.              |
| `chapters-bootstrap-environment.yml` | manual                   | One-time setup of an environment: resources, first deploy, first admin.    |
| `_chapters-validate.yml`             | called                   | **Internal.** Shared validation.                                           |
| `_chapters-deploy.yml`               | called                   | **Internal.** Shared build → deploy.                                       |

The two deploys are the repository's, not this project's
([.github/workflows/README.md](../../../.github/workflows/README.md)): the
database is shared, and it deploys — `_database-deploy.yml`, owned by
`packages/database` — before every project that reads it.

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
`database` job migrates it first, as a deploy would;
`chapters-restore-database.yml` or
`chapters-reset-preview-data.yml` is how that gets undone. See [environments.md](environments.md#branch-previews).

## Undoing a database change

`npm run db:events` (scripts/db-events.mjs) lists, through `gh`, the recent
moments CI changed an environment's database: migration steps that applied
something, preview resets, and restores. Picking one dispatches
`chapters-restore-database.yml` with the moment that event's step started, which D1's
Time Travel rewinds to. A restore is listed like any other event, so it can be
undone the same way.

The script finds events by step name (`Apply D1 migrations`,
`Drop every table`, `Restore the database`), and `tests/unit/db-events.spec.ts`
holds those names to the workflows, so renaming a step fails CI rather than
quietly dropping it from the list. A restore keeps its environment and
timestamp in the run's name, because the run API returns no inputs.

Restoring rewinds the whole database, `d1_migrations` included, so the next
migrating run re-applies whatever its branch still has. It doesn't roll back
the Worker: on staging or production, deploy matching code if the schema moves
backwards. Production's restore runs under the `chapters-production` GitHub Environment,
so its protection rules apply.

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
and what it means for writing a migration. Production's database deploy exports
D1 to a private R2 bucket before migrating, since D1 has no transactional DDL to
roll back into.

The bucket is `local-chapter-sites-db-backups`, keyed by environment and run, and
the run's summary names the object. It is never a workflow artifact, because
those are downloadable by anyone once the repository is public. To fetch one:

```bash
npx wrangler r2 object get local-chapter-sites-db-backups/production/<run>-<attempt>.sql \
  --remote --file backup.sql
```

Deploys to one environment are serialised rather than cancelled — a run killed
between the migrations and the deploys after them would leave a migrated
database in front of the previous Workers.

## Bootstrap is strictly first-time

`chapters-bootstrap-environment.yml` aborts if the environment's D1 database already
exists, before creating, migrating or deploying anything — an existing database
means the environment was already bootstrapped, and migrating and deploying it
is the deploy workflows' job. The check precedes every side effect, so an
aborted bootstrap changes nothing.

That means a bootstrap that dies partway cannot be retried. If one fails after
creating the database:

1. Commit the `database_id` from the job summary into `wrangler.jsonc` and
   `packages/database/wrangler.jsonc`.
2. Let the normal deploy workflow migrate and deploy.
3. Run the two bootstrap-only steps by hand: push the Resend key, and run the
   seed SQL from the "Seed the first global admin" step.

   ```bash
   printf '%s' "$RESEND_API_KEY" | npx wrangler secret put RESEND_API_KEY --env <env>
   ```

Or, if the environment holds nothing worth keeping, delete the D1 database in
the Cloudflare dashboard and bootstrap again from scratch.

Re-running bootstrap is also not a no-op on permissions: seeding re-grants the
global admin role, so it would resurrect an admin revoked through the UI.

# Workflows

How CI/CD is wired. **To stand up a new environment, or to find out what
Cloudflare/Resend/GitHub setup is required, see
[`docs/environments.md`](../../docs/environments.md)** — this file only covers
the workflows themselves.

| File                        | Trigger                         | What it does                                                                  |
| --------------------------- | ------------------------------- | ----------------------------------------------------------------------------- |
| `pull-request.yml`          | PR into `main`/`env/production` | Validates the branch. No credentials, so fork PRs work.                       |
| `deploy-staging.yml`        | push to `main`                  | Validates, then deploys the `staging` environment.                            |
| `deploy-production.yml`     | push to `env/production`        | Validates, backs up D1, then deploys the `production` environment.            |
| `preview.yml`               | PR into `main`/`env/production` | Uploads a version per branch and comments its preview URL. Skipped for forks. |
| `preview-teardown.yml`      | PR closed                       | Deletes the versions wearing that branch's preview alias.                     |
| `preview-sweep.yml`         | weekly / manual                 | Deletes every preview with no open pull request behind it.                    |
| `reset-preview-data.yml`    | manual                          | Drops, re-migrates and reseeds the shared preview database.                   |
| `bootstrap-environment.yml` | manual                          | One-time setup of an environment: resources, first deploy, first admin.       |
| `_validate.yml`             | called                          | **Internal.** Shared validation.                                              |
| `_deploy.yml`               | called                          | **Internal.** Shared build → migrate → deploy.                                |

Files prefixed with `_` are reusable workflows invoked with `uses:` by the
workflows above. They have no triggers of their own and are not meant to be run
directly.

Promotion is a fast-forward: merge `main` into `env/production` (or open a PR
between them) and the production deploy runs off that push.

## Previews are uploads, not deploys

`preview.yml` runs `wrangler versions upload`, which never changes what a
deployed Worker serves — so it needs none of the serialisation the deploys
below do, and a failed preview cannot affect anything. The per-PR concurrency
group cancels superseded runs, since the alias would only be reassigned by the
next push anyway.

It shares one database with every other open preview, so it applies migrations
where the deploy workflows would; `reset-preview-data.yml` is how that gets
undone. See [docs/environments.md](../../docs/environments.md#branch-previews).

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

Migrations run **before** the deploy: `0002` is not backward-compatible (it
replaces `meeting_location_content` with `meeting_location_doc`), so the new
code must never be live against the old schema. Production exports D1 to a
30-day workflow artifact first, since D1 has no transactional DDL to roll back
into and `0002` drops a column.

Deploys to one environment are serialised rather than cancelled — a run killed
between `d1 migrations apply` and `wrangler deploy` would leave a migrated
database in front of the previous Worker.

## Bootstrap is strictly first-time

`bootstrap-environment.yml` aborts if the environment's D1 database already
exists, before creating, migrating or deploying anything — an existing database
means the environment was already bootstrapped, and migrating and deploying it
is the deploy workflows' job. The check precedes every side effect, so an
aborted bootstrap changes nothing.

That means a bootstrap that dies partway cannot be retried. If one fails after
creating the database:

1. Commit the `database_id` from the job summary into `wrangler.jsonc`.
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

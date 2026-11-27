# Database

The D1 database every project shares: its schema, as numbered migrations, and
which database each environment uses. No project owns it. A project's own
tables are documented by that project (chapters' in its
[docs/data-model.md](../../apps/chapters/docs/data-model.md)), and its SQL
stays in its own code, written in whatever language it is in.

| File             | What it holds                                                                |
| ---------------- | ---------------------------------------------------------------------------- |
| `migrations/`    | Every table's schema, in order, each file saying why it exists               |
| `wrangler.jsonc` | The D1 database behind each environment: local, preview, staging, production |
| `package.json`   | Wrangler, which the database's deploy runs from here                         |

## Using it from a project

A Worker binds the database in its own `wrangler.jsonc`, restating the entry for
each environment from this one with its `migrations_dir` pointed back here:
Wrangler reads one config per Worker and has no way to import another. A test in
the project holds its copy to this file (chapters'
`tests/unit/database.spec.ts`), so a copy that drifts fails CI rather than
binding a different database.

Anything that runs `wrangler d1` against the database and doesn't bind it — a
build reading from it, a one-off query — can point at this file instead:

```sh
npx wrangler d1 execute DB --remote --env staging --config ../../packages/database/wrangler.jsonc \
  --command "SELECT count(*) FROM chapters"
```

Every project that reads the database lists `packages/database/**` in its
workflows' paths, so a migration runs the checks of everything it could break.

This package's own checks are `npm ci && npm run ci` here: Prettier, and that
the migrations apply in order to an empty database. `database-pull-request.yml`
runs them on every pull request touching it.

## Deploying

The database deploys like a project of its own, and first: applying pending
migrations, and on production taking a backup before it. That is
`.github/workflows/_database-deploy.yml`, run under the GitHub Environments
`database-preview`, `database-staging` and `database-production`, each holding a
`CLOUDFLARE_API_TOKEN` with Account → D1:Edit (production's also with Workers R2
Storage:Edit, for the backup bucket).

- **Staging and production** deploy per environment, not per project:
  `deploy-staging.yml` and `deploy-production.yml` validate, deploy the
  database, then deploy each project that reads it, in one run holding one
  group. A project never migrates the database itself.
- **Production backs up before migrating**, since D1 has no transactional DDL
  to roll back into. The export goes to the private R2 bucket
  `sortitionusa-database-backups`, kept 30 days and keyed by environment and
  run, and the run's summary names the object. It is never a workflow
  artifact, because those are downloadable by anyone once the repository is
  public. To fetch one:

  ```sh
  npx wrangler r2 object get sortitionusa-database-backups/production/<run>-<attempt>.sql \
    --remote --file backup.sql
  ```

- **Previews** share one database across every branch of every project. Each
  project's pull request workflow deploys the database to it before uploading
  its preview, with no concurrency group: two branches may migrate it at once,
  and GitHub would otherwise cancel all but one queued run.

## Migrations

They are not listed here: the number orders them, the filename says what
changed, and the header comment in each file explains why.

- **Every migration is backward-compatible.** It lands under every project's
  live code, and only some of those projects redeploy after it — so a
  migration must leave working everything the deployed code of every project
  reads and writes. Change a schema in steps: add the new column or table,
  move each project onto it and deploy them, and only then, in a later
  migration, drop what nothing reads any more. `0002`, which replaced a column
  in one step, predates the database being shared and would break this rule
  now.
- **Write the reason in the file.** Existing migrations explain what they
  protect against; keep that up.
- **A migration is a change to every project at once.** Run every reading
  project's tests before calling one done, not only the project that asked for
  it.
- **Never edit a migration that has run anywhere.** `d1_migrations` records it
  by name, so an edit reaches only databases that haven't applied it yet.
- New columns on existing tables need a default or nullability that works for
  rows already in flight — `0003` documents exactly why its column is nullable
  and why that isn't a bypass.

Restoring, resetting the preview data and bootstrapping an environment are
still chapters' workflows
([docs/environments.md](../../apps/chapters/docs/environments.md)); now that
the database has Environments of its own, they could move here.

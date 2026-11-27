# Database

The D1 database every project shares: its schema, as numbered migrations, and
which database each environment uses. No project owns it. A project's own
tables are documented by that project (chapter-sites' in its
[docs/data-model.md](../../apps/chapter-sites/docs/data-model.md)), and its SQL
stays in its own code, written in whatever language it is in.

| File             | What it holds                                                                |
| ---------------- | ---------------------------------------------------------------------------- |
| `migrations/`    | Every table's schema, in order, each file saying why it exists               |
| `wrangler.jsonc` | The D1 database behind each environment: local, preview, staging, production |

## Using it from a project

A Worker binds the database in its own `wrangler.jsonc`, restating the entry for
each environment from this one with its `migrations_dir` pointed back here:
Wrangler reads one config per Worker and has no way to import another. A test in
the project holds its copy to this file (chapter-sites'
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

## Migrations

Applied by `wrangler d1 migrations apply DB` from any project that binds the
database. They are not listed here: the number orders them, the filename says
what changed, and the header comment in each file explains why.

- **Write the reason in the file.** Existing migrations explain what they
  protect against; keep that up.
- **A migration is a change to every project at once.** Run every reading
  project's tests before calling one done, not only the project that asked
  for it.
- **Migrations run before the deploy**, not after — `0002` is not
  backward-compatible, so new code must never run against the old schema. Today
  chapter-sites' deploy is what applies them, exporting production to a private
  R2 bucket first since D1 has no transactional DDL to roll back into
  ([its workflows](../../apps/chapter-sites/docs/workflows.md)).
- **One preview database serves every branch of every project**, so a branch's
  migration lands for every open preview at once. Both chapter-sites' and the
  website's preview jobs apply pending migrations to it before building.
- New columns on existing tables need a default or nullability that works for
  rows already in flight — `0003` documents exactly why its column is nullable
  and why that isn't a bypass.

Restoring, resetting the preview data and bootstrapping an environment are
chapter-sites' workflows for now, because they run under its GitHub
Environments, which hold the Cloudflare tokens and production's protection
rules ([docs/environments.md](../../apps/chapter-sites/docs/environments.md)).

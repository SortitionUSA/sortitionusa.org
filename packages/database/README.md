# Database

The D1 database every project shares: its schema, as numbered migrations, and
which database each environment uses. No project owns it. A project's own
tables are documented by that project (chapters' in its
[docs/data-model.md](../../apps/chapters/docs/data-model.md)), and its SQL
stays in its own code, written in whatever language it is in.

| File                 | What it holds                                                                |
| -------------------- | ---------------------------------------------------------------------------- |
| `migrations/`        | Every table's schema, in order, each file saying why it exists               |
| `future-migrations/` | Migrations waiting for a later deploy ("Migrations", below)                  |
| `wrangler.jsonc`     | The D1 database behind each environment: local, preview, staging, production |
| `package.json`       | Wrangler, which the database's deploy runs from here                         |

## Using it from a project

A Worker binds the database in its own `wrangler.jsonc`, restating the entry for
each environment from this one: Wrangler reads one config per Worker and has no
way to import another. A test in the project holds its copy to this file
(chapters' `tests/unit/database.spec.ts`), so a copy that drifts fails CI rather
than binding a different database.

Only the local binding names a `migrations_dir`, pointed back here, so the
project can migrate its own local database for development and tests. The
deployed ones name none: a deployed database is migrated from this package
alone, by the workflows below, so a `wrangler d1 migrations apply --remote` run
from a project fails, finding no migrations.

Anything that runs `wrangler d1` against the database and doesn't bind it — a
build reading from it, a one-off query — can point at this file instead:

```sh
npx wrangler d1 execute DB --remote --env staging --config ../../packages/database/wrangler.jsonc \
  --command "SELECT count(*) FROM chapters"
```

Every project that reads the database lists `packages/database/**` in its
workflows' paths, so a migration runs the checks of everything it could break.

This package's own checks are `npm ci && npm run ci` here: Prettier, and the
tests in `tests/` — that the migrations apply in order to an empty database,
and the scripts' own. `database-pull-request.yml` runs them on every pull
request touching it.

## Locally

Every project's local commands share one copy of the database, and of its
media buckets: `.wrangler/state` here, which Miniflare keeps and git
ignores. chapters' and the website's dev servers and `npm run preview`, and
their `db:migrate:local`, `media:seed:local` and seed commands, all name it,
so an account made signing in on chapters is the one the website sees. The
test suites keep their own.

`scripts/dev-all.mjs` runs chapters' and the website's dev servers together, as
either project's `npm run dev:all`: it migrates the local copy, adds the
people's photos and the library's images, and starts both, on hostnames under one local root domain so
that signing in works across them as it does deployed:

| Where                                         | What                                 |
| --------------------------------------------- | ------------------------------------ |
| `http://sortitionusa.localhost:4322`          | the website                          |
| `http://accounts.sortitionusa.localhost:4321` | the accounts host, where you sign in |
| `http://<slug>.sortitionusa.localhost:4321`   | a chapter                            |

Browsers resolve every `*.localhost` name to this machine and count it as a
secure context, so the sites' `Secure` cookies work over http there, and the
one cookie they share, scoped to `sortitionusa.localhost`, reaches each of
them. Chrome and Firefox do; Safari doesn't, so use one of those. No email is
sent locally: chapters' dev server prints each sign-in link instead.

Run `npm install` in both projects first. Ctrl-C stops both servers, and either
one stopping stops the other; on a first run, Vite can stop chapters' while it
optimizes its dependencies, and running it again is the fix. Both write the one
SQLite file, so now and then a write answers `SQLITE_BUSY`, which deployed D1
never does; try again. For accounts and chapters to look at, apps/chapters'
e2e seed:

```sh
cd apps/chapters
npx wrangler d1 execute DB --local --persist-to ../../packages/database/.wrangler/state \
  --file=./tests/e2e/seed.sql
```

## Deploying

The database deploys like a project of its own, and first: applying pending
migrations, and on production taking a backup before it. That is
`.github/workflows/_database-deploy.yml`, run under the GitHub Environments
`database-preview`, `database-staging` and `database-production`, each holding a
`CLOUDFLARE_API_TOKEN` with Account → D1:Edit and Workers R2 Storage:Edit (for
the media buckets bootstrap creates, and on production the backup
bucket).

- **Staging and production** deploy per environment, not per project:
  `deploy-staging.yml` and `deploy-production.yml` validate, deploy the
  database, then deploy each project that reads it, in one run holding one
  group. A project never migrates the database itself.
- **Production backs up before migrating**, since D1 has no transactional DDL
  to roll back into, and twice a week besides (below). The export goes to the
  private R2 bucket `database-backups`, kept 30 days and keyed by environment
  and run, and the run's summary names the object. It is never a workflow
  artifact, because those are downloadable by anyone once the repository is
  public. To fetch one:

  ```sh
  npx wrangler r2 object get database-backups/production/<run>-<attempt>.sql \
    --remote --file backup.sql
  ```

  The wiki's deploys back its own database up into the same bucket, under
  `wiki-<environment>/` ([apps/wiki/README.md](../../apps/wiki/README.md#backups)).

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
  migration, drop what nothing reads any more.
- **Write that later migration with the change that needs it**, in
  `future-migrations/`, which no environment applies. Its filename has no
  number, since it can't know its place yet. Once every project is deployed to
  every environment without what it drops, a pull request of its own moves it
  into `migrations/`, numbered, and takes out what is left in the code, such as
  the column's type.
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

## Bootstrapping an environment

Actions → **Bootstrap environment** (`bootstrap-environment.yml`) adds whatever
of an environment's infrastructure is missing. This package's part
(`_database-bootstrap.yml`) is the D1 database, migrated, and the people-media
and library-media buckets; then each project adds its own — for chapters, its R2 bucket, its
Worker and its first global admins
([its docs](../../apps/chapters/docs/environments.md#4-run-the-bootstrap-workflow)),
and for the website, its Worker.

It only ever adds. Each part is created only if it doesn't exist, and what does
exist is left exactly as it is: an existing database is adopted without being
migrated, since migrating it is the deploys' job, after their backup; an
existing Worker isn't redeployed; and no stored secret, bucket object or admin
is replaced. So running it again is how something new reaches an environment
that is already set up — and how a run that died partway is finished. The one
thing it refuses is a database that exists under the configured name while
`wrangler.jsonc` commits some other id.

Terraform isn't used for this: it converges on its configuration, modifying or
replacing whatever has drifted — the opposite of adding only — and needs a
state backend, while the Workers, migrations and admin it would manage are
wrangler's and the app's anyway.

**Then commit the `database_id` it prints** into that environment's entry here
and in each project that binds the database (chapters' and the website's
`wrangler.jsonc`). The run patches only its own checkouts, and every deploy
refuses to run while a placeholder is left.

## People media

The photos the `people` table's `photo` column names live in the
`PEOPLE_MEDIA` bucket each environment's entry in `wrangler.jsonc` names, at
`people/<photo>`, and the website serves them at `/people/<photo>`. `media/`
holds the ones the migrations' rows name. Bootstrap adds each to the bucket
under its path in `media/`, skipping any key the bucket already holds
(`scripts/seed-media.mjs`), so a photo replaced in the bucket stays replaced.
A project serving them binds the bucket in its own config, restating this
one's, and holds the copy to it in its tests, as with the database.

The library's images have a bucket of their own, `LIBRARY_MEDIA`, bound by the
website alone. The seeded items name images there at `library/<name>`, from
`media/library/`; one a member uploads is there too, under a random name the
website gives it.

To add an image for a new row, put it in `media/people/` or `media/library/`,
and run bootstrap for each environment once the migration naming it is merged:
a deploy migrates the database but adds no media, so until then the site shows
a broken image. Preview gets it from **Reset preview data** too.

A Worker can't deploy while a bucket it binds doesn't exist, and staging's and
production's GitHub Environments admit only `main` and `env/production`, so
bootstrap can't create a new bucket there before the change binding it lands.
Create it empty in the Cloudflare dashboard first, in each environment, under
the name `wrangler.jsonc` gives it; bootstrap adds the images afterwards.

Chapters binds `PEOPLE_MEDIA` too, for account photos: `users.photo_key` names
either a photo uploaded on the website's `/account`, at `users/<random>.<ext>`,
or
a person's photo at `people/<photo>` for an account linked to that person
(`0025`). Replacing an account's photo deletes only under `users/`. The website
serves an upload at `/photos/users/<name>`.

## Resetting preview or staging

Actions → **Reset preview data** (`reset-preview-data.yml`) is the way back to a
clean preview: it adds whatever the buckets lack of `media/` on the ref you run
it from, drops every table, replays that ref's migrations
(`_database-reset.yml`), then has each project
seed its own fixtures — chapters' are the ones its browser suite uses, plus real
global admins, the `ADMIN_EMAIL` secret on `chapters-preview`. It only ever
touches `preview`, and holds the `preview-data` group.

Actions → **Reset staging** (`reset-staging.yml`) does the same to staging, and
empties its media as well: the people-media and library-media buckets and
chapters' media bucket,
through R2's S3 API (`.github/actions/empty-r2-bucket`), since wrangler can't
list a bucket. It then refills them as bootstrap would — the images in
`media/`, and chapters' first global admins, the `ADMIN_EMAIL` secret on
`chapters-staging` — and redeploys the website, whose prerendered pages read
the database. Staging is left as bootstrap would leave it, with no fixtures.
It runs only from `main`, as staging's deploys do, and holds the
`deploy-staging` group. The wiki's database isn't part of it.

Neither can reach production. The drop is an event like a migration
([below](#undoing-a-change)), so Time Travel can undo it for 30 days; nothing
brings back a deleted object.

## Scheduled backups

**Database · Backup** (`database-backup.yml`) exports production on Monday and
Thursday mornings (UTC), so the bucket holds a recent export however long it
has been since a deploy took one. Each run then proves its backup restores: it
fetches the object back out of R2 the way a restore would, and
`npm run backup:verify` loads it into an empty local D1, checks every table
holds the rows the export wrote, runs SQLite's `quick_check` and
`foreign_key_check`, applies production's pending migrations on top, and
holds the result to the schema those migrations build from nothing. Production's
means `env/production`'s: the schedule runs from `main`, as every schedule
does, but checks out the code a restored database would be deployed with. A failed
run is GitHub's usual email to whoever last changed the schedule. A schedule
that stops is not a failure: GitHub disables a public repository's schedules
after 60 days without a commit, and says so only on the Actions tab, so after
a quiet spell check the workflow is still enabled.

The same check runs on any export, from the bucket or not:

```sh
npm run backup:verify -- backup.sql
```

It runs under the GitHub Environment `database-production-backup`, not
`database-production`: production's is meant to require a reviewer, and a
schedule has nobody to approve it. Give it its own `CLOUDFLARE_API_TOKEN`
secret (D1:Edit, which `wrangler d1 export` needs, and Workers R2
Storage:Edit), the `CLOUDFLARE_ACCOUNT_ID` variable holding production's
account, no reviewers, and deployment branches limited to `main`.

An export is for what Time Travel can't reach — anything older than its 30
days, or a database that is gone. Restoring one means a new database:
`wrangler d1 create`, then `wrangler d1 execute <name> --remote --file
backup.sql`, then committing its id wherever the old one was, as after
bootstrap. Time Travel ([below](#undoing-a-change)) is the way back for
anything more recent.

## Undoing a change

`npm run db:events` (`scripts/db-events.mjs`) lists, through `gh`, the recent
moments CI changed an environment's database: migration steps that applied
something, preview resets, and restores. Picking one dispatches
**Database · Restore** (`database-restore.yml`) with the moment that event's
step started, which D1's Time Travel rewinds to. A restore is listed like any
other event, so it can be undone the same way.

```sh
npm run db:events                      # preview, last 30 days
npm run db:events -- --env staging --days 7
npm run db:events -- --list            # print, don't offer
```

The script finds events by step name (`Apply D1 migrations`, `Drop every table`,
`Restore the database`), and `tests/db-events.test.mjs` holds those names to the
workflows, so renaming a step fails CI rather than quietly dropping it from the
list. A restore keeps its environment and timestamp in the run's name, because
the run API returns no inputs.

Restoring rewinds the whole database, `d1_migrations` included, so the next
migrating run re-applies whatever its branch still has. It rolls back no
project's Worker: on staging or production, deploy matching code if the schema
moves backwards. A restore runs under the `database-<environment>` GitHub
Environment, so production's protection rules apply, and holds the same group
as that environment's deploy (or, on preview, its reset).

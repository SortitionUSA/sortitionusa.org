# Workflows

Every project's workflows live here, because GitHub reads them from the
repository root only. Each carries its project's name, acts only on that
project's paths, and documents itself in the project's own docs. Its
concurrency groups carry the name too, since a group spans the repository.

| Prefix                    | Project                                       | Documented in                                                              |
| ------------------------- | --------------------------------------------- | -------------------------------------------------------------------------- |
| `chapters-`, `_chapters-` | [apps/chapters](../../apps/chapters/)         | [docs/environments.md](../../apps/chapters/docs/environments.md#workflows) |
| `website-`, `_website-`   | [apps/website](../../apps/website/)           | [README.md](../../apps/website/README.md#ci-and-previews)                  |
| `wiki-`, `_wiki-`         | [apps/wiki](../../apps/wiki/)                 | [README.md](../../apps/wiki/README.md#ci-and-deploys)                      |
| `skins-`                  | [packages/skins](../../packages/skins/)       | [README.md](../../packages/skins/README.md)                                |
| `astro-`                  | [packages/astro](../../packages/astro/)       | [README.md](../../packages/astro/README.md)                                |
| `accounts-`               | [packages/accounts](../../packages/accounts/) | [README.md](../../packages/accounts/README.md)                             |
| `database-`, `_database-` | [packages/database](../../packages/database/) | [README.md](../../packages/database/README.md)                             |
| `workflows-`              | [.github](../)                                | [below](#pull-request-checks)                                              |
| none                      | every project, per environment                | [below](#per-environment)                                                  |

A leading underscore marks a reusable workflow, called with `uses:` and never
triggered on its own.

A step more than one workflow takes is a composite action in
`.github/actions/`: `store-backup` puts a database backup in the private
`database-backups` bucket, for the D1 deploys and the wiki's alike, and
`back-up-d1` exports D1 into it, for the production deploy and
`database-backup.yml`'s schedule, `empty-r2-bucket` deletes every object in a
staging or preview bucket, for the staging reset's three media buckets, and
`global-admins` reads the addresses the bootstrap and the resets make global
admins.

Push-triggered deploys have no required checks to block, so they filter their
trigger by path directly; pull request workflows can't
([below](#pull-request-checks)).

## Per environment

The workflows that act on a whole environment are the exception to one set per
project, and carry no prefix:

| File                        | Trigger                  | What it does                                                                                       |
| --------------------------- | ------------------------ | -------------------------------------------------------------------------------------------------- |
| `deploy-staging.yml`        | push to `main`           | Validates, migrates the shared database, then deploys chapters and the website to staging.         |
| `deploy-production.yml`     | push to `env/production` | The same for production, backing the database up before migrating it.                              |
| `bootstrap-environment.yml` | manual                   | Adds whatever an environment lacks: the database, then each project; safe to re-run.               |
| `reset-preview-data.yml`    | manual                   | Drops and re-migrates the shared preview database, then reseeds each project's fixtures.           |
| `reset-staging.yml`         | manual                   | Drops and re-migrates staging's database, empties its media, then refills both as bootstrap would. |

Each does the shared database's part first, then each project's, in one run
under one concurrency group, because the schema must be in place before any
project's code or data that needs it
([packages/database/README.md](../../packages/database/README.md#deploying)).
Deploys to one environment queue rather than cancel: a run killed between the
migrations and the deploys would leave a migrated database in front of the
previous Workers. Bootstrap adds only what is missing, so a run that dies
partway is finished by running it again. A project's own `_<project>-*.yml` does
only that project's part, and the database's `_database-*.yml` only the
database's. The wiki reads nothing of the shared database, so it deploys from
its own `wiki-deploy-staging.yml` and `wiki-deploy-production.yml` instead.
The database's side of them, and restoring it, is
[packages/database/README.md](../../packages/database/README.md).

Promotion is a fast-forward: merge `main` into `env/production` (or open a PR
between them) and the production deploy runs off that push.

## Pull request checks

A project's PR workflow starts on every pull request, and its first job,
`changes`, works out from the pull request's files whether anything the project
builds from changed. When nothing did, the project's jobs are skipped. The
trigger is not filtered by path: a required check whose workflow never starts
stays pending, and blocks a pull request that only touched another project.

Each PR workflow ends in a `result` job named `<Project> checks`, and those are
the only checks main's branch protection requires:

| Check              | Workflow                     |
| ------------------ | ---------------------------- |
| `Accounts checks`  | `accounts-pull-request.yml`  |
| `Astro checks`     | `astro-pull-request.yml`     |
| `Chapters checks`  | `chapters-pull-request.yml`  |
| `Database checks`  | `database-pull-request.yml`  |
| `Skins checks`     | `skins-pull-request.yml`     |
| `Website checks`   | `website-pull-request.yml`   |
| `Wiki checks`      | `wiki-pull-request.yml`      |
| `Workflows checks` | `workflows-pull-request.yml` |

`result` needs every other job in its workflow, runs with `if: always()`, and
fails if any of them failed or was cancelled. So a project nothing touched
passes, and a project that changed passes only if its jobs did. It has to run
even when the run is cancelled, because a skipped required check counts as
passing.

The jobs themselves aren't required. A job in a reusable workflow reports as
`Validate / <job>` when its caller runs and as `Validate` when it's skipped, so
no one name reports on every pull request.

`workflows-pull-request.yml` holds every PR workflow to this on any pull
request that changes `.github/`: a `result` job with `if: always()`, that needs
every other job, under a name no other `result` job has and that the table
above lists (it greps this file for it). A job left out of `needs` could fail
without blocking a merge.

So a new PR workflow ends in a `result` job like the others, and its name goes
in the table and in branch protection's required checks — the one step no
check can see is missing.

A preview job links its preview from the pull request through its GitHub
Environment's `url` — the "View deployment" button — rather than a comment.
Every pull request shares the project's one preview environment, so a newer
preview of another branch marks this one's deployment inactive; the alias
itself still serves, and the run's summary keeps its URL.

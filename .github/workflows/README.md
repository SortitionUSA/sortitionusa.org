# Workflows

Every project's workflows live here, because GitHub reads them from the
repository root only. Each carries its project's name, acts only on that
project's paths, and documents itself in the project's own docs.

| Prefix                    | Project                                       | Documented in                                              |
| ------------------------- | --------------------------------------------- | ---------------------------------------------------------- |
| `chapters-`, `_chapters-` | [apps/chapters](../../apps/chapters/)         | [docs/workflows.md](../../apps/chapters/docs/workflows.md) |
| `website-`, `_website-`   | [apps/website](../../apps/website/)           | [README.md](../../apps/website/README.md#ci-and-previews)  |
| `wiki-`, `_wiki-`         | [apps/wiki](../../apps/wiki/)                 | [README.md](../../apps/wiki/README.md#ci-and-deploys)      |
| `skins-`                  | [packages/skins](../../packages/skins/)       | [README.md](../../packages/skins/README.md)                |
| `astro-`                  | [packages/astro](../../packages/astro/)       | [README.md](../../packages/astro/README.md)                |
| `accounts-`               | [packages/accounts](../../packages/accounts/) | [README.md](../../packages/accounts/README.md)             |
| `database-`, `_database-` | [packages/database](../../packages/database/) | [README.md](../../packages/database/README.md)             |
| `workflows-`              | [.github](../)                                | [below](#pull-request-checks)                              |
| none                      | every project, per environment                | below                                                      |

The workflows that act on a whole environment are the exception to one set per
project, and carry no prefix: `deploy-staging.yml`, `deploy-production.yml`,
`bootstrap-environment.yml` and `reset-preview-data.yml`. Each does the shared
database's part first, then each project's, in one run under one concurrency
group, because the schema must be in place before any project's code or data
that needs it. Bootstrap only adds what an environment lacks and modifies
nothing, so it is safe to run again. A project's own `_<project>-*.yml` does only that project's
part, and the database's `_database-*.yml` only the database's. The wiki reads
nothing of the shared database, so it deploys from its own
`wiki-deploy-staging.yml` and `wiki-deploy-production.yml` instead.

A leading underscore marks a reusable workflow, called with `uses:` and never
triggered on its own.

A step more than one project's workflows take is a composite action in
`.github/actions/`: `store-backup` puts a database backup in the private
`database-backups` bucket, and decides that bucket and its expiry, for the D1
deploys and the wiki's alike.

Push-triggered deploys have no required checks to block, so they filter their
trigger by path directly.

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
above lists. A job left out of `needs` could fail without blocking a merge.

A new PR workflow ends in a `result` job like the others. Add its name to the
table and to branch protection's required checks; until it's in branch
protection, nothing requires it, and no check can see that it isn't.

A preview job links its preview from the pull request through its GitHub
Environment's `url` — the "View deployment" button — rather than a comment.
Every pull request shares the project's one preview environment, so a newer
preview of another branch marks this one's deployment inactive; the alias
itself still serves, and the run's summary keeps its URL.

# Workflows

Every project's workflows live here, because GitHub reads them from the
repository root only. Each carries its project's name, triggers only on that
project's paths, and documents itself in the project's own docs.

| Prefix                    | Project                                       | Documented in                                              |
| ------------------------- | --------------------------------------------- | ---------------------------------------------------------- |
| `chapters-`, `_chapters-` | [apps/chapters](../../apps/chapters/)         | [docs/workflows.md](../../apps/chapters/docs/workflows.md) |
| `website-`, `_website-`   | [apps/website](../../apps/website/)           | [README.md](../../apps/website/README.md#ci-and-previews)  |
| `wiki-`, `_wiki-`         | [apps/wiki](../../apps/wiki/)                 | [README.md](../../apps/wiki/README.md#ci-and-deploys)      |
| `skins-`                  | [packages/skins](../../packages/skins/)       | [README.md](../../packages/skins/README.md)                |
| `astro-`                  | [packages/astro](../../packages/astro/)       | [README.md](../../packages/astro/README.md)                |
| `database-`, `_database-` | [packages/database](../../packages/database/) | [README.md](../../packages/database/README.md)             |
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

A pull request's checks run whatever it touches, so a project's PR workflow
starts on every pull request and skips its jobs when nothing of the project's
changed, rather than filtering its trigger by path: a required check whose
workflow never starts stays pending, and blocks a PR that only touched another
project. Push-triggered deploys have no required checks to block, so they
filter by path directly.

A preview job links its preview from the pull request through its GitHub
Environment's `url` — the "View deployment" button — rather than a comment.
Every pull request shares the project's one preview environment, so a newer
preview of another branch marks this one's deployment inactive; the alias
itself still serves, and the run's summary keeps its URL.

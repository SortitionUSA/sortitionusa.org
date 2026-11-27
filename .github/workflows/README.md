# Workflows

Every project's workflows live here, because GitHub reads them from the
repository root only. Each carries its project's name, triggers only on that
project's paths, and documents itself in the project's own docs.

| Prefix                              | Project                                         | Documented in                                                   |
| ----------------------------------- | ----------------------------------------------- | --------------------------------------------------------------- |
| `chapter-sites-`, `_chapter-sites-` | [apps/chapter-sites](../../apps/chapter-sites/) | [docs/workflows.md](../../apps/chapter-sites/docs/workflows.md) |
| `website-`                          | [apps/website](../../apps/website/)             | [README.md](../../apps/website/README.md#ci-and-previews)       |
| `skins-`                            | [packages/skins](../../packages/skins/)         | [README.md](../../packages/skins/README.md)                     |
| `database-`                         | [packages/database](../../packages/database/)   | [README.md](../../packages/database/README.md)                  |

A leading underscore marks a reusable workflow, called with `uses:` and never
triggered on its own.

A pull request's checks run whatever it touches, so a project's PR workflow
starts on every pull request and skips its jobs when nothing of the project's
changed, rather than filtering its trigger by path: a required check whose
workflow never starts stays pending, and blocks a PR that only touched another
project. Push-triggered deploys have no required checks to block, so they
filter by path directly.

Each project's preview comment on a pull request starts with an HTML marker
naming the project, and is found by it to be updated. `gh pr comment
--edit-last` would edit whichever comment the bot left last, which on a PR
touching two projects is the other one's.

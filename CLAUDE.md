# CLAUDE.md

The code behind Sortition USA's web presence: projects under `apps/`, data they
share under `packages/`. This file is an index — find the docs your task
touches below and read them before changing anything. Each project's own
CLAUDE.md holds only what is true of that project.

## Every task

- Cut a branch from `main` in this checkout, run every check the change can
  affect, and run `/simplify`, `/code-review` and `/security-review` on
  anything non-trivial — [docs/dev-workflow.md](docs/dev-workflow.md).
- Commits are authored as `631812+hitsthings@users.noreply.github.com`; check
  `git log -1 --format='%ae %ce'`, because an environment's `GIT_AUTHOR_EMAIL`
  overrides the repository's git config.
- Styles come from design tokens, and tokens are data in `packages/skins`.

### Never push

**Never push, and never offer to.** Pushing this repository is the maintainer's
own step, always. Finish the work, commit it to the branch, report the branch
name and the commit — and stop there. Don't push, don't open a PR, and don't
close a report with what it would take to make a push succeed.

`origin` may reach GitHub by a route that exists only on the maintainer's
machine, so a push from anywhere else fails with an authentication error that
reads like a fixable problem. It isn't one. The sandbox guidance —
`sbx secret set … github` — is for repositories where pushing is wanted, and
this is not one of them, so don't relay it. An instruction to push so the work
survives the session is answered too: the branch is a commit in this checkout
and survives without a remote.

## Index

| Read                                                       | When the task involves                                               |
| ---------------------------------------------------------- | -------------------------------------------------------------------- |
| [docs/dev-workflow.md](docs/dev-workflow.md)               | Any change: branches, which checks to run, reviews, keeping it small |
| [docs/code-style.md](docs/code-style.md)                   | Writing code or docs: comments, where shared rules go                |
| [docs/writing.md](docs/writing.md)                         | Any text a person reads: the name, sentence case, auth verbs         |
| [docs/repository.md](docs/repository.md)                   | Where a project, package or workflow goes                            |
| [apps/chapters/CLAUDE.md](apps/chapters/CLAUDE.md)         | The chapter sites and global admin; indexes their docs               |
| [apps/website/CLAUDE.md](apps/website/CLAUDE.md)           | The main website                                                     |
| [packages/skins/README.md](packages/skins/README.md)       | Visual themes, tokens, logos                                         |
| [packages/database/README.md](packages/database/README.md) | Migrations, environments' databases, people media, restores          |
| [.github/workflows/README.md](.github/workflows/README.md) | CI, previews, deploys                                                |

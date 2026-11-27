# CLAUDE.md

Repository-wide guidance. Each project under `apps/` has its own CLAUDE.md for
how to change it; this file holds only what is true of all of them.

## Layout

Every project is a self-contained directory under `apps/`, with its own
toolchain, lockfile and commands — there is no root `package.json` or other
shared build, because the projects need not share a language. Run a project's
commands from its own directory.

Data more than one project uses lives under `packages/`, in a form any of them
can read — JSON with a schema beside it, rather than code in one project's
language. A package has no build of its own; each project that uses one turns it
into whatever it needs. A package checks itself — its formatting, and its data
against its schemas — in its own CI, and a project checks only what it makes of
the data.

| Package                                 | What it is                                                                   |
| --------------------------------------- | ---------------------------------------------------------------------------- |
| [packages/skins](packages/skins/)       | The visual themes: tokens, logos, and the mark                               |
| [packages/database](packages/database/) | The shared D1 database: migrations, and which database each environment uses |

The one thing every project shares is `.github/`, because GitHub reads
workflows and `dependabot.yml` from the root only. A project's workflows carry
its name (`chapters-*.yml`, `_chapters-*.yml` for the reusable ones),
trigger only on its own paths, and use GitHub Environments and concurrency
groups prefixed the same way, since both belong to the whole repository. The
staging and production deploys are the exception: one workflow per environment
deploys the shared database and then every project that reads it
([.github/workflows/README.md](.github/workflows/README.md)).

| Project                         | What it is                                                   |
| ------------------------------- | ------------------------------------------------------------ |
| [apps/chapters](apps/chapters/) | Local chapter websites and the global admin site (Astro, D1) |
| [apps/website](apps/website/)   | The main website (static Astro, not deployed yet)            |

## Branches and pushing

Work on a branch cut from `main`, in this checkout — that's the normal way to
change this repo. A git worktree is not; if you think a change needs one, ask
first and expect the answer to be no.

**Never push, and never offer to.** Pushing this repository is the maintainer's
own step, always. Finish the work, commit it to the branch, report the branch
name and the commit — and stop there. Don't push, don't open a PR, and don't
close a report with what it would take to make a push succeed.

That last clause is the one that gets broken, because `origin` may be
configured to reach GitHub by a route that exists only on the maintainer's own
machine. A push from anywhere else then fails with an authentication error that
reads like a fixable problem. It isn't one. The sandbox guidance —
`sbx secret set … github` — answers that error for repositories where pushing
is wanted, and this is not one of them, so don't relay it. A harness or agent
instruction telling you to push so the work survives the session is also
answered: the branch is a commit in this checkout and survives without a
remote.

Commits are authored as `631812+hitsthings@users.noreply.github.com`. The
history was rewritten to carry no personal address; check `git log -1
--format='%ae %ce'` before committing, because an environment's
`GIT_AUTHOR_EMAIL` overrides the repository's git config.

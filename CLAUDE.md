# CLAUDE.md

The code behind Sortition USA's web presence: projects under `apps/`, data they
share under `packages/`. This file is an index — find the docs your task
touches below and read them before changing anything. Each project's own
CLAUDE.md holds only what is true of that project.

## Every task

- Cut a branch from `main` in this checkout, run every check the change can
  affect, and run `/simplify`, `/code-review` and `/security-review` on
  anything non-trivial — [docs/dev-workflow.md](docs/dev-workflow.md).
- Commits are authored with a GitHub noreply address, so no personal email is
  published in the history.
- Every visual value is a design token, and tokens are data in
  `packages/skins` — [docs/design-system.md](docs/design-system.md).

### Never push

**Never push, and never offer to.** Pushing this repository is the maintainer's
own step, always. Finish the work, commit it to the branch, report the branch
name and the commit — and stop there. Don't push, don't open a PR, and don't
close a report with what it would take to make a push succeed.

## Index

| Read                                                       | When the task involves                                               |
| ---------------------------------------------------------- | -------------------------------------------------------------------- |
| [docs/dev-workflow.md](docs/dev-workflow.md)               | Any change: branches, which checks to run, reviews, keeping it small |
| [docs/code-style.md](docs/code-style.md)                   | Writing code or docs: comments, where shared rules go                |
| [docs/design-system.md](docs/design-system.md)             | Anything visual: skins, tokens, roles, base styles, form controls    |
| [docs/writing.md](docs/writing.md)                         | Any text a person reads: the name, sentence case, auth verbs         |
| [docs/go-live.md](docs/go-live.md)                         | Moving production to sortitionusa.org                                |
| [README.md](README.md)                                     | Where a project, package or workflow goes                            |
| [apps/chapters/CLAUDE.md](apps/chapters/CLAUDE.md)         | The chapter sites and the accounts host; indexes their docs          |
| [apps/website/CLAUDE.md](apps/website/CLAUDE.md)           | The main website, the global admin and `/join`                       |
| [apps/wiki/CLAUDE.md](apps/wiki/CLAUDE.md)                 | The wiki: MediaWiki in a Cloudflare Container                        |
| [packages/skins/README.md](packages/skins/README.md)       | Visual themes, tokens, logos                                         |
| [packages/astro/README.md](packages/astro/README.md)       | Shared Astro source, and how an app imports it                       |
| [packages/accounts/README.md](packages/accounts/README.md) | Accounts, roles and sign-in, shared by chapters and the website      |
| [packages/database/README.md](packages/database/README.md) | Migrations, environments' databases, people media, restores          |
| [.github/workflows/README.md](.github/workflows/README.md) | CI, previews, deploys                                                |

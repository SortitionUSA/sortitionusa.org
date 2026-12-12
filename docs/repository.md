# Repository layout

Every project is a self-contained directory under `apps/`, with its own
toolchain, lockfile and commands — there is no root `package.json` or other
shared build, because the projects need not share a language. Run a project's
commands from its own directory.

| Project                            | What it is                                                                              |
| ---------------------------------- | --------------------------------------------------------------------------------------- |
| [apps/chapters](../apps/chapters/) | Every local chapter's site (`<slug>.sortitionusa.org`) and the global admin (Astro, D1) |
| [apps/website](../apps/website/)   | The main website at the bare domain (static Astro)                                      |
| [apps/wiki](../apps/wiki/)         | The wiki at `wiki.<domain>` (MediaWiki in a Cloudflare Container, MariaDB)              |

What more than one project uses lives under `packages/`, in a form any of them
can read ([code-style.md](code-style.md#shared-data-is-data)). A package checks
itself — its formatting, and its data against its schemas — in its own CI, and
a project checks only what it makes of the package.

| Package                                    | What it is                                                                   |
| ------------------------------------------ | ---------------------------------------------------------------------------- |
| [packages/skins](../packages/skins/)       | The visual themes: tokens, logos, and the mark                               |
| [packages/astro](../packages/astro/)       | Astro source every site shares: skins, components, email, HTML escaping      |
| [packages/accounts](../packages/accounts/) | Accounts, roles and sign-in, shared by chapters and the website              |
| [packages/database](../packages/database/) | The shared D1 database: migrations, and which database each environment uses |

## `.github/`

The one thing every project shares, because GitHub reads workflows and
`dependabot.yml` from the root only. A project's workflows carry its name
(`chapters-*.yml`, `_chapters-*.yml` for the reusable ones), act only on its
own paths, and use GitHub Environments and concurrency groups prefixed the same
way, since both belong to the whole repository. The staging and production
deploys are the exception: one workflow per environment deploys the shared
database and then every project that reads it ([.github/workflows/README.md](../.github/workflows/README.md)). The
wiki reads only the organization's socials from it, for its footer, when its
image is built, so it deploys from its own workflow.

## `.dockerignore`

The wiki's image is built from the root, so that it can copy from `packages/`,
and the root's `.dockerignore` is that build's alone: it leaves out everything
but what `apps/wiki/Dockerfile` copies.

# sortitionusa.org

Code behind Sortition USA's web presence. Each project lives in its own
directory under `apps/`, with its own toolchain, lockfile and commands — there
is no root `package.json` or other shared build, because the projects need not
share a language. Start with that project's README, and run its commands from
its own directory.

| Project                         | What it is                                                                                                                  |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| [apps/chapters](apps/chapters/) | Every local chapter's site (`<slug>.sortitionusa.org`) and the accounts host everyone signs in on (Astro, D1)               |
| [apps/website](apps/website/)   | The main website at the bare domain, `sortitionusa.org`, with the global admin and becoming a member (Astro, mostly static) |
| [apps/wiki](apps/wiki/)         | The wiki at `wiki.<domain>`: MediaWiki in a Cloudflare Container, MariaDB                                                   |

What more than one project uses lives under `packages/`, in a form any of them
can read ([docs/code-style.md](docs/code-style.md#shared-data-is-data)). A
package checks itself in its own CI, and a project checks only what it makes of
the package.

| Package                                 | What it is                                                                            |
| --------------------------------------- | ------------------------------------------------------------------------------------- |
| [packages/skins](packages/skins/)       | The visual themes: tokens, logos, and the mark                                        |
| [packages/astro](packages/astro/)       | Astro source every site shares: skins, components, layouts, email, HTML escaping      |
| [packages/accounts](packages/accounts/) | Accounts, roles and sign-in, shared by chapters and the website                       |
| [packages/database](packages/database/) | The shared D1 database: migrations, each environment's database, and the people media |

## `.github/`

The one thing every project shares, because GitHub reads workflows and
`dependabot.yml` from the root only. A project's workflows carry its name and
act only on its own paths; the workflows that act on a whole environment carry
none ([.github/workflows/README.md](.github/workflows/README.md)).

## `.dockerignore`

The wiki's image is built from the root, so that it can copy from `packages/`,
and the root's `.dockerignore` is that build's alone: it leaves out everything
but what `apps/wiki/Dockerfile` copies.

## License

Licensed under the [GNU GPL v3](LICENSE).

# sortitionusa.org

Code behind Sortition USA's web presence. Each project lives in its own
directory under `apps/` with its own toolchain; start with that project's
README. [docs/repository.md](docs/repository.md) says how the repository is
laid out, including the shared `packages/`.

| Project                         | What it is                                                                                           |
| ------------------------------- | ---------------------------------------------------------------------------------------------------- |
| [apps/chapters](apps/chapters/) | Every local chapter's site (`<slug>.sortitionusa.org`) and the accounts host everyone signs in on    |
| [apps/website](apps/website/)   | The main website at the bare domain, `sortitionusa.org`, with the global admin and becoming a member |
| [apps/wiki](apps/wiki/)         | The wiki at `wiki.<domain>`: MediaWiki in a Cloudflare Container                                     |

CI for all of them is in [.github/workflows](.github/workflows/).

Licensed under the [GNU GPL v3](LICENSE).

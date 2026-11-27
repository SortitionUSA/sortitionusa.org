# sortitionusa.org

Code behind Sortition USA's web presence. Each project lives in its own
directory under `apps/` with its own toolchain; start with that project's
README.

| Project                         | What it is                                                                                |
| ------------------------------- | ----------------------------------------------------------------------------------------- |
| [apps/chapters](apps/chapters/) | Every local chapter's site (`<slug>.sortitionusa.org`) and the global admin (`chapters.`) |
| [apps/website](apps/website/)   | The main website at the bare domain, `sortitionusa.org` (static Astro)                    |

CI for all of them is in [.github/workflows](.github/workflows/), one prefixed
set of workflows per project.

Licensed under the [GNU GPL v3](LICENSE).

# sortitionusa.org

Code behind Sortition USA's web presence. Each project lives in its own
directory under `apps/` with its own toolchain; start with that project's
README.

| Project                                   | What it is                                                                                |
| ----------------------------------------- | ----------------------------------------------------------------------------------------- |
| [apps/chapter-sites](apps/chapter-sites/) | Every local chapter's site (`<slug>.sortitionusa.org`) and the global admin (`chapters.`) |
| [apps/website](apps/website/)             | The main website (static Astro; not deployed yet)                                         |

CI for all of them is in [.github/workflows](.github/workflows/), one prefixed
set of workflows per project.

Licensed under the [GNU GPL v3](LICENSE).

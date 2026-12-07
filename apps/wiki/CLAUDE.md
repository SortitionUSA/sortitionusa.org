# CLAUDE.md

What is true of the wiki alone; read the [root CLAUDE.md](../../CLAUDE.md)
first, and [README.md](README.md) for commands, how it fits together, CI and
setting up an environment.

## What this is

MediaWiki in a Cloudflare Container, behind the Worker in `src/index.ts`. The
container's disk doesn't survive a sleep or a deploy, so anything that must
persist goes in the database (MariaDB Cloud) or, one day, R2 — never on disk.

## Rules

- **Configuration is environment variables.** `container/LocalSettings.php`
  reads every secret and per-environment value with `wikiEnv()`; the Worker
  passes the ones named in `PASSED` (`src/index.ts`), and `compose.yaml`
  supplies them locally. A new setting goes in all three.
- **One container.** `start.sh` may update the schema when a container
  starts, which is only safe because one runs at a time. Keep `max_instances`
  at 1 and the single instance name in `src/index.ts`.
- **Rights come from chapters.** Everyone signs in through chapters, and each
  login's groups are made exactly what chapters sends
  (`container/LocalSettings.php`, "Who may do what"). Give a right to a
  group here, never to `user`: having an account is not permission to write.
- **The skin is Vector, restyled.** The wiki's pages are Vector 2022's own
  markup; the site's header, footer and default skin reach them through
  `scripts/site-skin.mjs`, which the image runs (README.md, "The site's
  look"). Change the look there or in `packages/`, never through
  `MediaWiki:Common.css` or `Common.js` on the wiki.
- **A preview's database is a cleaned copy of staging's.** An extension or
  an upgrade that adds a table or column holding something of a person's —
  an address, an email, a token, a preference — adds it to
  `preview/clean.sql` too (README.md, "Previews").
- **The image is built from the repository's root,** to read `packages/`. A
  file the image reads has to be let in by the root's `.dockerignore`.

## Checks

`npm run ci` and `npm run test:smoke` are this project's checks
([docs/dev-workflow.md](../../docs/dev-workflow.md)). The smoke test needs
Docker. `npm run ci`'s deploy dry run leaves the image out
(`--containers-rollout none`), because Cloudflare's containers are amd64 and
a build on an arm64 machine fails without emulation; the smoke test builds it
for the machine it runs on.

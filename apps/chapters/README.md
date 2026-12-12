# chapters

Multi-tenant websites for Sortition USA's local chapters. One Astro app,
deployed as a single Cloudflare Worker, serving every chapter from its own
subdomain — `dc.sortitionusa.org`, `nyc.sortitionusa.org` — plus the accounts
host, `accounts.sortitionusa.org`, where everyone signs in.

Adding a chapter is a row in the database and a DNS record. There is no
per-chapter build, branch, or deploy.

## What it does

**Per chapter (`<slug>.sortitionusa.org`)**

- A public page (`/`): its logo, name, level, location, website, chairs and
  description; its Google Calendar; how many members it has and why to join;
  and where to follow it.
- A members' page (`/members`): who belongs, its resources, and a gallery any
  member can add to. Its admins change roles, add and remove people, and
  decide requests to join in the same list. Someone has one role in a chapter:
  member, editor, admin or chair, of whom there are two at most.
- A settings page (`/settings`): a section each for what the chapter shows and
  how it works, each control offered to whoever holds its capability.
- Per-event `.ics` downloads, generated per occurrence, and calendar feeds to
  subscribe to.
- A chapter can require approval for new members.

A chapter's `/login` sends the visitor to the accounts host, and its `/signup`
to the main website's `/join`.

**The accounts host (`accounts.sortitionusa.org`)**

- Signing in, by emailed magic link, for every chapter, the main website and
  the wiki, and the `/account` page every host links to.
- Handing someone signed in here to a chapter, or to the main website, with a
  single-use SSO handoff (no session cookie is ever shared across
  subdomains), and keeping them signed in, or out, on each in step.
- The wiki's OpenID Connect provider.

The global admin — chapters, their levels, global and per-chapter roles, the
national member list — and becoming a member (`/join`) are the main website's
([apps/website](../website/)), built on the same database and the same
`packages/accounts`. The accounts host's own `/admin` and `/join` send there.

## Stack

| Piece     | Choice                                                                           |
| --------- | -------------------------------------------------------------------------------- |
| Framework | Astro 7, `output: "server"`, `@astrojs/cloudflare` adapter                       |
| Runtime   | Cloudflare Workers                                                               |
| Database  | Cloudflare D1 (SQLite), plain SQL via the `DB` binding                           |
| Files     | Cloudflare R2 (`CHAPTER_MEDIA`, `PEOPLE_MEDIA`), served through our own routes   |
| Email     | Resend                                                                           |
| Forms     | Tom Select (comboboxes) and flatpickr (dates), over native controls              |
| Tests     | Vitest (unit), `@cloudflare/vitest-pool-workers` (integration), Playwright (e2e) |

No ORM, no component framework, no client-side router. Client-side JavaScript
enhances forms that work without it.

## Quick start

No Cloudflare account is needed for local development — D1 and R2 are emulated
by Miniflare.

```bash
nvm use                    # Node from .nvmrc
npm install
npm run db:migrate:local   # applies migrations to the local database, shared with the website
npm run media:seed:local   # the leadership photos linked accounts show
npm run dev                # http://accounts.sortitionusa.localhost:4321
npm run dev:all            # this and the website together (below)
```

Locally every site sits under one root domain, `sortitionusa.localhost`, which
browsers resolve to this machine for every subdomain:
`dc.sortitionusa.localhost:4321` is the `dc` chapter and
`accounts.sortitionusa.localhost:4321` the accounts host. `npm run dev:all`
runs the website beside it, at `sortitionusa.localhost:4322`, against the same
local database, so signing in works across all of them as it does deployed
([packages/database's README](../../packages/database/README.md#locally)).
Use Chrome or Firefox.

The database starts empty; the fastest way to get something to look at is the
e2e seed:

```bash
npx wrangler d1 execute DB --local --persist-to ../../packages/database/.wrangler/state \
  --file=./tests/e2e/seed.sql
```

That creates three chapters (`dc`, `nyc`, `sf`) and users including
`admin@example.com` (DC admin) and `global@example.com` (global admin). No
email is sent locally: the dev server prints each sign-in link in its output
instead, for you to open. The dev-only hooks are in
[docs/auth.md](docs/auth.md#development-and-test-hooks).

## Scripts

| Command                     | What it does                                                                |
| --------------------------- | --------------------------------------------------------------------------- |
| `npm run dev`               | Astro dev server with real bindings via Miniflare                           |
| `npm run dev:all`           | This dev server and the website's together, signing in across both          |
| `npm run preview`           | Build, then serve through `wrangler dev` (closer to prod)                   |
| `npm run db:migrate:local`  | Apply migrations to the local Miniflare D1                                  |
| `npm run media:seed:local`  | Fill the local people-media bucket from `packages/database/media`           |
| `npm run lint` / `lint:fix` | ESLint + Prettier                                                           |
| `npm run typecheck`         | `astro check` + `tsc --noEmit`                                              |
| `npm run test:unit`         | Pure-function tests, no bindings                                            |
| `npm run test:integration`  | Worker-pool tests against a real migrated D1                                |
| `npm run test:e2e`          | Playwright against a built Worker (`npx playwright install chromium` first) |
| `npm run ci`                | Exactly what CI runs: lint, typecheck, unit, integration, build             |
| `npm run cf-typegen`        | Regenerate `worker-configuration.d.ts` from `wrangler.jsonc`                |

Deploys go through GitHub Actions; `deploy:staging` / `deploy:production` exist
for emergencies. There is deliberately no bare `npm run deploy`.

## Repo map

```
src/
  middleware.ts        Runs on every request: tenant, session, roles, security headers
  pages/
    *.astro            Chapter pages (/, members, settings, account, login, signup)
    global/            Accounts host pages (middleware rewrites / → /global)
    api/               Auth, SSO handoff, OpenID Connect, .ics and feeds, dev/test hooks
    media/, photos/    Chapter media and account photos from R2
    skins/             The skins' stylesheets and files, prerendered
  actions/             Astro actions — every form POST, with capability checks
  lib/
    tenant/            Host header → tenant, and the other sites' origins
    chapters/          Default-deny pages, settings changes, roster, links
    events/            Recurrence expansion, RRULE, .ics and feeds
    db/                Chapters' own tables; the rest are packages/accounts'
    r2/                Upload validation, key layout, serving
    oidc/              The wiki's OpenID Connect endpoints
    time/, forms/      Timezones and VTIMEZONE; form scripts
  layouts/, theme/     Layouts over packages/astro's, chapter-only components
tests/                 unit / integration / e2e
docs/                  See below
preview/               The branch-preview router
```

Accounts, sessions, roles and capabilities are `packages/accounts`, shared with
the main website. CI lives at the repository root, in
`.github/workflows/*chapters-*.yml`.

## Documentation

| Document                                       | Covers                                                                     |
| ---------------------------------------------- | -------------------------------------------------------------------------- |
| [docs/architecture.md](docs/architecture.md)   | Multi-tenancy, the request lifecycle, layering, media, events              |
| [docs/auth.md](docs/auth.md)                   | Login, sessions, the SSO handoff, the wiki's sign-in, headers              |
| [docs/rbac.md](docs/rbac.md)                   | Roles and capabilities, and who may change what                            |
| [docs/data-model.md](docs/data-model.md)       | Tables, relationships, migration conventions                               |
| [docs/design-system.md](docs/design-system.md) | What only chapters draws: accents, the level badge, controls               |
| [docs/testing.md](docs/testing.md)             | The three test tiers and what belongs in each                              |
| [docs/environments.md](docs/environments.md)   | Standing up an environment, and how CI, deploys and bootstrap fit together |

Conventions — comments, formatting, copy — are the repository's
([docs/code-style.md](../../docs/code-style.md),
[docs/writing.md](../../docs/writing.md)); the rules this project must not
break are in [CLAUDE.md](CLAUDE.md).

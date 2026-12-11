# chapters

Multi-tenant websites for Sortition USA's local chapters. One Astro app,
deployed as a single Cloudflare Worker, serving every chapter from its own
subdomain — `dc.sortitionusa.org`, `nyc.sortitionusa.org` — plus the accounts
host, `accounts.sortitionusa.org`, where everyone signs in.

Adding a chapter is a row in the database and a DNS record. There is no
per-chapter build, branch, or deploy.

## What it does

**Per chapter (`<slug>.sortitionusa.org`)**

- A public page: its logo, name, status, location, website, chairs and
  description; its Google Calendar; how many members it has and why to join;
  and where to follow it.
- A members' page (`/members`): who belongs, its resources, and a gallery any
  member can add to. Its admins change roles, add and remove people, and
  decide requests to join in the same list. Someone has one role in a chapter:
  member, editor, admin or chair, of whom there are two at most.
- An admin page (`/admin`): a section each for what the chapter shows and how
  it works, each control offered to whoever holds its capability.
- Passwordless sign-up and login by emailed magic link.
- Per-event `.ics` downloads, generated per occurrence.
- Chapters can be public or members-only, open to sign-ups or closed, and can
  require approval for new members.

**The accounts host (`accounts.sortitionusa.org`)**

- Signing up and signing in, by magic link, for every chapter, the main
  website and the wiki, and the `/account` page every host links to.
- Handing someone signed in here to a chapter, or to the main website, with a
  single-use SSO handoff (no session cookie is ever shared across
  subdomains), and keeping them signed in, or out, on each in step.
- The wiki's OpenID Connect provider.

The global admin — chapters, their levels, global and per-chapter roles, the
national member list — and becoming a member (`/join`) are the main website's
([apps/website](../website/)), at `/admin` and `/join`, built on the same
database and the same `packages/accounts`. The accounts host's own `/admin` and
`/join` send there.

## Stack

| Piece     | Choice                                                                           |
| --------- | -------------------------------------------------------------------------------- |
| Framework | Astro 7, `output: "server"`, `@astrojs/cloudflare` adapter                       |
| Runtime   | Cloudflare Workers                                                               |
| Database  | Cloudflare D1 (SQLite), plain SQL via the `DB` binding                           |
| Files     | Cloudflare R2 (`CHAPTER_MEDIA`), served through our own route                    |
| Email     | Resend                                                                           |
| Editor    | ProseMirror, over a hand-written validated document schema                       |
| Tests     | Vitest (unit), `@cloudflare/vitest-pool-workers` (integration), Playwright (e2e) |

No ORM, no component framework, no client-side router. The only client-side
JavaScript of consequence is the rich-text editor, and every page it appears on
still works without it.

## Quick start

No Cloudflare account is needed for local development — D1 and R2 are emulated
by Miniflare.

```bash
nvm use                    # Node from .nvmrc
npm install
npm run db:migrate:local   # applies migrations to the local database, shared with the website
npm run media:seed:local   # the leadership photos 0025 gives linked accounts
npm run dev                # http://accounts.sortitionusa.localhost:4321
npm run dev:all            # this and the website together (below)
```

Locally every site sits under one root domain, `sortitionusa.localhost`, which
browsers resolve to this machine for every subdomain: `dc.sortitionusa.localhost:4321`
is the `dc` chapter and `accounts.sortitionusa.localhost:4321` the accounts host.
`npm run dev:all` runs the website beside it, at `sortitionusa.localhost:4322`,
against the same local database, so signing in works across all of them as it
does deployed ([packages/database's README](../../packages/database/README.md#locally)).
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
instead, for you to open.

The e2e suite reads its links back from a dev-only route instead:

```
GET /api/test/last-token?email=admin@example.com&purpose=login
```

That route, and the `X-Dev-Chapter-Slug` header the e2e suite uses instead of
real DNS, are both gated behind `ENABLE_DEV_TENANT_HEADER`, which is never set
in any deployed environment.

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
  middleware.ts        Runs on every request: tenant, session, roles, framing headers
  pages/
    *.astro            Chapter-tenant pages (home, login, signup, location)
    admin/             Chapter admin area
    global/            Global admin pages (middleware rewrites / → /global)
    api/               Auth, SSO handoff, .ics, dev-only test hook
    media/[...key].ts  Tenant-scoped R2 reads
  actions/             Astro actions — every form POST, with capability checks
  lib/
    tenant/            Host header → tenant
    auth/              Sessions, magic links, SSO handoff, remembered browsers
    rbac/              Capabilities and the checks over them
    db/                One module per table; hand-written SQL
    events/            Recurrence expansion and .ics generation
    richtext/          Validated document schema, renderer, editor
    r2/                Upload validation and key layout
  layouts/, theme/     Layouts over packages/astro's, the default skin, chapter-only components
scripts/               The preview deploy's helpers
tests/                 unit / integration / e2e
docs/                  See below
preview/               The preview router and entry wrapper
```

CI lives at the repository root, in `.github/workflows/*chapters-*.yml`.

## Documentation

| Document                                     | Covers                                                          |
| -------------------------------------------- | --------------------------------------------------------------- |
| [docs/architecture.md](docs/architecture.md) | Multi-tenancy, the request lifecycle, layering, content, media  |
| [docs/auth.md](docs/auth.md)                 | Login, sessions, the SSO handoff, roles and capabilities        |
| [docs/data-model.md](docs/data-model.md)     | Tables, relationships, migration conventions                    |
| [docs/testing.md](docs/testing.md)           | The three test tiers and what belongs in each                   |
| [docs/environments.md](docs/environments.md) | Standing up staging/production: Cloudflare, Resend, GitHub, DNS |
| [docs/workflows.md](docs/workflows.md)       | How CI, deploys, and bootstrap fit together                     |

## Conventions

- **Comments explain _why_.** The codebase leans on comments that record the
  reasoning behind a non-obvious choice — especially security ones. When you
  change such code, update the comment or explain why the reasoning no longer
  holds.
- **Every mutation is an Astro action** with an explicit capability check as
  its first statement. Pages check with `requireCapability`.
- **Nothing trusts the client for tenancy.** The chapter always comes from
  `locals.tenant`, never from a form field or query parameter.
- **Tokens are stored hashed** (SHA-256, base64url). The raw value only ever
  exists in a cookie, an email, or a URL.
- Formatting is Prettier (110 columns); `npm run lint` is the arbiter.

# local-chapter-sites

Multi-tenant websites for Sortition USA's local chapters. One Astro app,
deployed as a single Cloudflare Worker, serving every chapter from its own
subdomain — `dc.sortitionusa.org`, `nyc.sortitionusa.org` — plus a global admin
site at `chapters.sortitionusa.org`.

Adding a chapter is a row in the database and a DNS record. There is no
per-chapter build, branch, or deploy.

## What it does

**Per chapter (`<slug>.sortitionusa.org`)**

- A public home page: description, group photo, the chapter's goal and
  co-chairs, and the next few upcoming events.
- A meeting-location page written in a small rich-text editor.
- Passwordless sign-up and login by emailed magic link.
- An admin area (`/admin`) for events, page content, chapter settings, roles,
  and membership requests — each section gated on a capability.
- Co-chairs named either by picking someone with a role in the chapter or by
  typing a name. A picked member is shown by the name they set on `/account`,
  never by their email address.
- Per-event `.ics` downloads, generated per occurrence.
- Chapters can be public or members-only, open to sign-ups or closed, and can
  require approval for new members.

**Globally (`chapters.sortitionusa.org`)**

- A map of every chapter, at `/map`, readable by anyone holding a role in any
  chapter — not just global admins. States with a chapter are shaded by that
  chapter's level and link to it; the rest are listed underneath.
- Set a chapter's level (Starting / Established / Leading / Local Partner).
  Chapters see their own level on their Design page but cannot change it.
- Create, remove, and reactivate chapters.
- Grant and revoke global-admin and per-chapter roles.
- Jump into any chapter's admin area without re-authenticating, via a
  single-use SSO handoff (no session cookie is ever shared across subdomains).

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
npm run db:migrate:local   # applies migrations into .wrangler/state
npm run dev                # http://localhost:4321
```

Chapter routing locally falls back to the leftmost hostname label, so
`http://dc.localhost:4321` resolves to the `dc` chapter and
`http://chapters.localhost:4321` to the global admin site. The database starts
empty; the fastest way to get something to look at is the e2e seed:

```bash
npx wrangler d1 execute DB --local --file=./tests/e2e/seed.sql
```

That creates three chapters (`dc`, `nyc`, `sf`) and users including
`admin@example.com` (DC admin) and `global@example.com` (global admin). Since
no email provider is configured locally, complete a login by reading the token
back from the dev-only route the tests use:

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
| `npm run preview`           | Build, then serve through `wrangler dev` (closer to prod)                   |
| `npm run db:migrate:local`  | Apply migrations to the local Miniflare D1                                  |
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
    map/               Generated US state outlines for the chapter map
  layouts/, theme/     Base/admin/global layouts, tokens, primitives
scripts/               Build-time generators (run by hand, output committed)
migrations/            Numbered D1 migrations
tests/                 unit / integration / e2e
docs/                  See below
.github/workflows/     CI, deploys, environment bootstrap
```

## Documentation

| Document                                                   | Covers                                                          |
| ---------------------------------------------------------- | --------------------------------------------------------------- |
| [docs/architecture.md](docs/architecture.md)               | Multi-tenancy, the request lifecycle, layering, content, media  |
| [docs/auth.md](docs/auth.md)                               | Login, sessions, the SSO handoff, roles and capabilities        |
| [docs/data-model.md](docs/data-model.md)                   | Tables, relationships, migration conventions                    |
| [docs/testing.md](docs/testing.md)                         | The three test tiers and what belongs in each                   |
| [docs/environments.md](docs/environments.md)               | Standing up staging/production: Cloudflare, Resend, GitHub, DNS |
| [.github/workflows/README.md](.github/workflows/README.md) | How CI, deploys, and bootstrap fit together                     |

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

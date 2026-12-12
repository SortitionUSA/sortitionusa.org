# CLAUDE.md

What is true of the chapter sites alone; read the [root CLAUDE.md](../../CLAUDE.md)
first, and [README.md](README.md) for what the project is.

## What this is, in one paragraph

A single Astro app deployed as one Cloudflare Worker, serving every Sortition USA
local chapter from its own subdomain (`dc.sortitionusa.org`) plus the accounts
host (`accounts.sortitionusa.org`), where everyone signs in, for the chapters,
the main website and the wiki. D1 for data, R2 for uploads, Resend for email,
magic links for login. Tenancy is derived from the `Host` header on every
request. The global admin and becoming a member (`/join`) are the main
website's (apps/website); the accounts, roles and sign-in code both apps run is
`packages/accounts`.

## Docs

| Read                                           | When the task involves                                             |
| ---------------------------------------------- | ------------------------------------------------------------------ |
| [docs/architecture.md](docs/architecture.md)   | Tenancy, the request lifecycle, layering, media, events            |
| [docs/auth.md](docs/auth.md)                   | Login, sessions, the SSO handoff, the wiki's sign-in, headers      |
| [docs/rbac.md](docs/rbac.md)                   | Roles, capabilities, change-scoped checks, national members        |
| [docs/data-model.md](docs/data-model.md)       | Tables, relationships, migration conventions                       |
| [docs/design-system.md](docs/design-system.md) | What only chapters draws: accents, the level badge, its controls   |
| [docs/testing.md](docs/testing.md)             | The three test tiers and what belongs in each                      |
| [docs/environments.md](docs/environments.md)   | Standing up an environment, previews, workflows, local development |

## Commands

Run from `apps/chapters`, where `package.json` is.

```bash
npm run dev                  # dev server (Miniflare-backed D1/R2)
npm run db:migrate:local     # apply migrations locally
npm run ci                   # lint + typecheck + unit + integration + build
npm run test:integration     # the tier most changes need
npm run test:e2e             # needs: npx playwright install chromium
npm run lint:fix             # eslint --fix + prettier --write
```

`npm run ci` and `npm run test:e2e` are this project's checks
([docs/dev-workflow.md](../../docs/dev-workflow.md)). Deploys happen in GitHub
Actions — don't run `wrangler deploy` by hand.

## Rules that are load-bearing

**A members-only chapter is default-deny.** Every page is closed to a
non-member except those in `ANONYMOUS_CHAPTER_PAGES` — the ways someone stops
being anonymous. Never invert it into a list of pages to _close_: a page
nobody listed would be public. Paths are canonicalized
(`packages/accounts/src/tenant/paths.ts`) before any match, even though
`trailingSlash: "never"` redirects the other spelling first — an authorization
rule that is only correct while a framework config says so is one config edit
from being wrong. See [docs/architecture.md](docs/architecture.md#the-request-lifecycle).

**Never trust the client for tenancy.** The chapter comes from `locals.tenant`,
never a form field, query parameter, or path segment. `requireChapterCapability`
returns the chapter row so handlers can't drift cross-tenant, and
chapter-scoped queries take the chapter id in the `WHERE` clause.

**Capabilities are narrow, and a requirement can be several of them.** One
capability names one action (`chapter.events.create`, not
`chapter.events.manage`); a list means _and_. Splitting one must not move an
authorization — every role that held the old name holds all the new ones. A
capability nothing checks reads as a guarantee and enforces nothing, and one
granted to nobody can only be refused, so the compiler rejects it
(`NoUngrantedCapability`). Nobody bypasses the table, the global admin
included. See [docs/rbac.md](docs/rbac.md).

**A capability is required when the request exercises it, not when the form
mentions it.** `defineChapterUpdateAction`'s `changes` callback pairs each
field with its capability and checks only the ones the submission changes; a
capability one branch needs is checked on that branch (`decideMembership`
asks `chapter.roles.grant` on approval only). Write the update you were handed
and nothing else — a field the diff calls unchanged was never authorized, and
reading a change set open in an action is an ESLint error. See
[docs/rbac.md](docs/rbac.md#change-scoped-checks).

**Every mutation is an Astro action built by a wrapper in
`src/actions/_shared.ts`.** `defineChapterAction` and
`defineChapterUpdateAction` take the capability as a required argument, so an
unguarded action can't be written; importing `defineAction` elsewhere in
`src/actions/` is an ESLint error. The one exception is `defineUserAction`,
for editing your own account: it hands the handler the authenticated user,
the only account it may write to — a handler there that takes a user id from
its input has defeated the wrapper. All of them pin `accept: "form"`, because
the forms are plain `<form method="POST">`. Pages check with
`requireCapability` in frontmatter.

**Sessions are host-scoped and cookies carry no `Domain`.** Crossing subdomains
goes through the SSO handoff. Don't widen the session cookie's scope; the
security headers, the media route and the handoff all assume it stays
host-only.

**All authentication happens on the accounts host, and chapters and the main
website align to it.** A chapter's `/login` redirects there and its `/signup`
to the main website's `/join`; `/api/auth/magic-link` and `/api/auth/verify`
404 on a chapter. Alignment (`packages/accounts/src/auth/alignment.ts`) means
a chapter session can only ever come from a handoff — several guards assume
that — and logout is global, since anything less is undone by the next
alignment. See [docs/auth.md](docs/auth.md#crossing-subdomains-session-alignment).

**Tokens are stored as SHA-256, consumed with a conditional `UPDATE`.** Never
persist a raw token, and never read-then-write to consume one.

**A bearer URL still asks the roles.** A calendar feed is fetched by Google
with no cookie, so its token says _who is asking_, never _what they may have_:
the route re-checks `hasChapterAccess` on every fetch, because ending someone's
membership has to stop their calendar, and the admin doing it will never think
to delete a URL they have not seen. For the same reason a public feed exists
only for a `public` chapter.

**A recurrence pattern the feed can't spell is a pattern we don't offer.**
Every anchor the schema stores has exactly one RRULE spelling, in
`src/lib/events/rrule.ts`. That is why `month_end` exists and "the 29th"
doesn't: `BYMONTHDAY=29` skips a February the site would still show a meeting
in, so `recurrencePatternOptions` offers no day past the 28th. Adding an anchor
means adding its rule and its case to `tests/unit/rrule.spec.ts`, which
re-expands what we publish with a real iCalendar engine and holds it to the
dates `expandOccurrences` renders.

**A DTSTART carries a TZID, and the calendar carries the VTIMEZONE.** An RRULE
repeats a wall clock, not an instant, so one anchored to UTC walks every
meeting an hour twice a year. `src/lib/time/vtimezone.ts` derives the zone's
transitions from ICU and reaches back a year before the oldest DTSTART — a
client resolving a date earlier than every change in the VTIMEZONE falls back
to UTC.

**Timestamps are computed SQL-side** with `datetime('now', ...)`. Binding a JS
`toISOString()` value into a comparison makes expired rows look valid.

**Every control a person types into is a component.** `<TextInput>`,
`<TextArea>`, `<Combobox>` and `<DateField>` — never a raw `<input>`,
`<textarea>` or `<select>`, which is an ESLint error. Checkbox, radio, file and
hidden inputs stay raw. A label belongs to `<Field>` (a `<label for>` anywhere
else is an ESLint error) and fields side by side to `<FieldRow>`. See
[the design system](../../docs/design-system.md#form-controls).

**No inline `<script>` or `<style>` in served HTML.** The app-wide CSP is
`script-src 'self'` with no nonces or hashes, which only works because there's
nothing inline to allow. Pass data to client code through `data-` attributes,
not `define:vars`; keep CSS in files Astro bundles (`inlineStylesheets` is
`"never"`), and put anything dynamic in a `style` attribute. `style-src-attr`
is the only inline concession. See [docs/auth.md](docs/auth.md#framing-and-headers).

**Never render stored content as markup.** What a chapter or a person writes
is rendered as text, never through `set:html`. Uploaded file types come from
magic bytes, not filenames.

**`ENABLE_DEV_TENANT_HEADER` gates the dev and test hooks**
(`X-Dev-Chapter-Slug`, `/api/test/last-token`, magic-link token capture). It
must never appear in `wrangler.jsonc` for any deployed environment. The
local-only hooks — printing a sign-in link instead of emailing it, and the
one-click logins of `src/pages/api/dev/` — are gated on `DEPLOYMENT` being
`local`, which only the top level of `wrangler.jsonc`, the one nothing
deploys, may say ([docs/auth.md](docs/auth.md#development-and-test-hooks)).

## Where things go

| Adding…                 | Goes in                                                                           |
| ----------------------- | --------------------------------------------------------------------------------- |
| SQL                     | `packages/accounts/src/db/<table>.ts`, or `src/lib/db/` for chapters' own         |
| A row shape             | `packages/accounts/src/db/types.ts`, mirroring the `CHECK` constraint             |
| A write path            | `src/actions/`, per-field capabilities in the `changes` callback                  |
| A new permission        | `packages/accounts/src/rbac/capabilities.ts`, a role that holds it, the checks    |
| A chapter setting       | A column, `ChapterDesignUpdate`, `designChanges`, its section of `/settings`      |
| Domain logic            | `src/lib/<area>/`, or `packages/accounts` if the website needs it too             |
| A chapter page          | `src/pages/`, linked from `src/theme/components/SiteHeader.astro`                 |
| A calendar feed         | `src/lib/events/icsFeed.ts` — one VEVENT per event, carrying its RRULE            |
| A global admin page     | apps/website's `src/pages/admin/`, guarded by its `refuseUnless`                  |
| An accounts host page   | `src/pages/global/` + `GLOBAL_PAGE_PATHS` in `src/middleware.ts`                  |
| A visual primitive      | `packages/astro/src/components/` — buttons, links, headings, fields, tables       |
| A visual value          | A token in `packages/skins` ([design system](../../docs/design-system.md))        |
| A form control          | `packages/astro/src/components/field.css` — one skin, every control wears it      |
| A labelled field        | `<Field>`, in a `<FieldRow>` if it shares a line                                  |
| A sometimes-asked field | `<Reveal>`, naming the control it follows — closed means disabled                 |
| User-facing copy        | Follow [docs/writing.md](../../docs/writing.md)                                   |
| A chapter accent        | `src/theme/palette.ts` — one key naming one of the skin's color groups            |
| A schema change         | A new file in `packages/database/migrations/`, explaining why                     |
| A sign-in client        | `packages/accounts/src/oidc/clients.ts` — the only list; there is no registration |

## Testing expectations

Pure logic → `tests/unit/`; anything touching D1, cookies, capabilities or an
API route → `tests/integration/`; e2e only for journeys a browser is part of.
Security fixes get an integration regression test, always. See
[docs/testing.md](docs/testing.md#what-to-test-where).

## Gotchas

- Middleware rewrites must use `next(path)`, not `context.rewrite(path)`, and
  must carry `url.search` — otherwise actions never run and `?_action=` is lost.
- **A page that handles an action must not render the `locals` snapshot.**
  Middleware resolves the tenant and session _before_ Astro runs the action, so
  the render answering a successful POST holds the row as it was before the
  save — old values under a "Saved." banner, and a manual retest passes because
  the second navigation refreshes everything. Answer success with
  `if (result && !result.error) return Astro.redirect("…?saved=1")`, or render
  `result?.data?.…` in preference to the snapshot (`/account` does the latter).
  `tests/unit/stale-render.spec.ts` enumerates the action-handling pages and
  insists on one of the two; the per-page check belongs in
  `tests/e2e/form-saves.spec.ts`, which never navigates between saving and
  asserting — doing so would pass against the bug.
- Blank form fields arrive as `null`; use `.nullish().transform(v => v ?? "")`
  or clearing a field silently fails validation and the whole save no-ops.
- Astro only coerces form fields to numbers when the unwrapped validator is a
  `ZodNumber`; a union of numeric literals always fails.
- `wrangler.jsonc`'s `vars`, `d1_databases` and `r2_buckets` are
  non-inheritable: every environment must restate them in full.
- The top-level `wrangler.jsonc` config is the _local_ environment and
  deliberately isn't named `chapters`, so a stray `wrangler deploy`
  can't overwrite production.

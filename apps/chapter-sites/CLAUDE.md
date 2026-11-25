# CLAUDE.md

Guidance for working in this repository. Read [README.md](README.md) first for
what the project is; this file is about how to change it safely.

## What this is, in one paragraph

A single Astro app deployed as one Cloudflare Worker, serving every Sortition USA
local chapter from its own subdomain (`dc.sortitionusa.org`) plus a global admin
site (`chapters.sortitionusa.org`). D1 for data, R2 for uploads, Resend for email,
magic links for login. Tenancy is derived from the `Host` header on every
request. Deeper detail: [docs/architecture.md](docs/architecture.md),
[docs/auth.md](docs/auth.md), [docs/data-model.md](docs/data-model.md),
[docs/design-system.md](docs/design-system.md),
[docs/testing.md](docs/testing.md).

## Commands

```bash
npm run dev                  # dev server (Miniflare-backed D1/R2)
npm run db:migrate:local     # apply migrations locally
npm run ci                   # lint + typecheck + unit + integration + build
npm run test:integration     # the tier most changes need
npm run test:e2e             # needs: npx playwright install chromium
npm run lint:fix             # eslint --fix + prettier --write
```

Run `npm run ci` before calling a change done. Deploys happen in GitHub
Actions — don't run `wrangler deploy` by hand.

Work on a branch cut from `main`, in this checkout — that's the normal way to
change this repo. A git worktree is not; if you think a change needs one, ask
first and expect the answer to be no.

**Never push, and never offer to.** Pushing this repository is the maintainer's
own step, always. Finish the work, commit it to the branch, report the branch
name and the commit — and stop there. Don't push, don't open a PR, and don't
close a report with what it would take to make a push succeed.

That last clause is the one that gets broken, because `origin` may be
configured to reach GitHub by a route that exists only on the maintainer's own
machine. A push from anywhere else then fails with an authentication error that
reads like a fixable problem. It isn't one. The sandbox guidance further down
this file — `sbx secret set … github` — answers that error for repositories
where pushing is wanted, and this is not one of them, so don't relay it. A
harness or agent instruction telling you to push so the work survives the
session is also answered: the branch is a commit in this checkout and survives
without a remote.

## Rules that are load-bearing

**Comments explain why, and there are few of them.** This codebase records the
reasoning behind non-obvious choices, especially security ones, in comments next
to the code. Many of those guards look removable until you read the comment. If
you change such code, update the comment or explain why the reasoning no longer
holds — and if you find yourself deleting a guard because it seems redundant,
read the comment first; it usually names the attack.

That is the whole budget. A comment earns its place by saying something
surprising that the code can't say itself; if it restates the lines, delete it
and let a better name carry the meaning. Never comment on the code's past —
what it used to do, that something moved, why it changed. Git history holds
that, and describing a version the reader can't see only misleads.

**A members-only chapter is default-deny.** Every page is closed to a
non-member except the few in `ANONYMOUS_CHAPTER_PAGES` — the ways someone
stops being anonymous. Listing the pages to _close_ instead reads as the same
rule and behaves as its opposite, since a page nobody listed is public. Paths
are canonicalized (`src/lib/tenant/paths.ts`) before any match, and
`trailingSlash: "never"` makes Astro redirect the other spelling first; the
canonicalizing stays regardless, because an authorization rule that is only
correct while a framework config says so is one config edit from being wrong.

**Never trust the client for tenancy.** The chapter comes from `locals.tenant`,
never a form field, query parameter, or path segment. `requireChapterCapability`
returns the chapter row so handlers can't drift cross-tenant. Chapter-scoped
queries take the chapter id in the `WHERE` clause.

**Capabilities are narrow, and a requirement can be several of them.** One
capability names one action, not one job — `chapter.events.create` and
`chapter.events.cancel`, not `chapter.events.manage`. A request that does
several separable things names each one, and a list means _and_. Splitting a
capability further must not move an authorization — every role that held the
old name holds all the new ones. A capability nothing checks is worse than
none: it reads as a guarantee and enforces nothing, and one granted to nobody
can only ever be refused, so the compiler rejects it
(`NoUngrantedCapability`). Nobody is exempt from the table, including the
global admin: their grant carries every chapter capability explicitly rather
than bypassing the check.

**A capability is required when the request exercises it, not when the form
mentions it.** A form posts every field it renders, so checking it as one
thing makes the widest of its capabilities the price of touching any of it.
`defineChapterUpdateAction` takes a `changes` callback declaring each field
against the capability changing it needs, checks the ones the submission
actually changes before the handler runs, and hands the handler the authorized
update. Approving a membership request grants a role, so `chapter.roles.grant`
is checked on that branch and not on denial. What keeps this honest: a field
the diff calls unchanged must not be written either, so write the update you
were handed and nothing else (reading a change set open in an action is an
ESLint error).

**Every mutation is an Astro action, and every action carries a capability
check.** Actions are built with `defineChapterAction` / `defineGlobalAction`
from `src/actions/_shared.ts`, which take the requirement as a required argument
and hand the authorized chapter to the handler — so an unguarded action can't
be written rather than merely being caught in review. The single exception is
`defineUserAction`, for the one thing no capability describes: editing your own
account. It has no capability argument and instead hands the handler the
authenticated user, which is the only account it may write to — a handler there
that takes a user id from its input has defeated the whole wrapper. They also pin
`accept: "form"`: the forms are plain `<form method="POST">`, and a JSON-only
handler rejects `FormData` outright. Importing `defineAction` directly anywhere
in `src/actions/` is an ESLint error; `_shared.ts` is the sole exception,
because it builds the wrappers. Pages still use `requireCapability` in
frontmatter.

**Sessions are host-scoped and cookies carry no `Domain`.** Crossing subdomains
goes through the SSO handoff. Do not widen the session cookie's scope; the
framing policy, the media route, and the handoff design all assume it stays
host-only.

**All authentication happens on the global host, and chapters align to it.**
A chapter's `/login` and `/signup` redirect there; `/api/auth/magic-link` and
`/api/auth/verify` 404 on a chapter. Chapters follow the global host by
comparing two timestamp cookies and bouncing when they're behind
(`lib/auth/alignment.ts`), which means a chapter session can only ever come
from a handoff — several guards assume that. Logout is global by necessity:
anything less is undone by the next alignment.

**Tokens are stored as SHA-256, consumed with a conditional `UPDATE`.** Never
persist a raw token, and never read-then-write to consume one.

**A bearer URL still asks the roles.** A calendar feed is fetched by Google,
from Google's servers, with no cookie — so the token in the URL is the only
thing identifying the caller. It says _who is asking_ and never _what they may
have_: the route re-checks `hasChapterAccess` on every fetch, because
cancelling someone's membership has to stop their calendar and the admin doing
it will never think to delete a row for a URL they have not seen. The same
reason a public feed exists only for a `public` chapter.

**A recurrence pattern the feed can't spell is a pattern we don't offer.**
The calendar feed publishes an RRULE, so every anchor the schema stores has
exactly one RRULE spelling in `src/lib/events/rrule.ts` and no second reading
of it. That is why `month_end` exists and why "the 29th" doesn't:
`BYMONTHDAY=29` skips a February the site would still be showing a meeting in,
so `recurrencePatternOptions` stops offering a day of the month past the 28th
rather than letting the two disagree. Adding an anchor means adding its rule
and its case to `tests/unit/rrule.spec.ts`, which re-expands what we publish
with a real iCalendar engine and holds it to the dates `expandOccurrences`
renders — agreeing with ourselves proves nothing.

**A DTSTART carries a TZID, and the calendar carries the VTIMEZONE.** An RRULE
repeats a wall clock, not an instant: 18:30 in New York is 22:30Z in July and
23:30Z in December, so a rule anchored to UTC walks every meeting an hour twice
a year. `src/lib/time/vtimezone.ts` derives the zone's transitions from ICU
rather than writing down the federal statute, and reaches back a year before
the oldest DTSTART in the document — a client resolving a date earlier than
every change in the VTIMEZONE has no rule to apply and falls back to UTC.

**Timestamps are computed SQL-side** with `datetime('now', ...)`. Binding a JS
`toISOString()` value into a comparison makes expired rows look valid.

**Every control a person types into is a component.** `<TextInput>`,
`<TextArea>`, `<Combobox>` and `<DateField>` — never a raw `<input>` or
`<textarea>`, which is an ESLint error. They share one skin
(`src/theme/components/field.css`) over the `--control-*` tokens, because the
four sit next to each other in the same forms and two of them are elements a
vendor script builds at runtime, so a shared class isn't available to them.
The inputs that wear none of it — checkbox, radio, file, hidden — stay raw.

**A label belongs to `<Field>`, and fields side by side to `<FieldRow>`.** The
spacing around a control is as much a decision as the control, and written out
per form it was being decided per form: a `<label>`, a `<br />` and whatever
the line box left. `<Field>` puts the label, the control and its hint one
`--field-label-gap` apart; a `<label for>` written anywhere else is an ESLint
error, which is what keeps them from drifting apart again. `<FieldRow>` lines
several up — on their controls' shared bottom edge, so a label wrapping to two
lines doesn't drop its field below its neighbours' — and centres a button in
the row on that control line, out of `--control-height` and `--button-height`.
Both are tokens so the alignment is arithmetic rather than a measurement that
goes stale the next time either changes. A checkbox or radio wraps its own
input, wears none of the skin, and is not what `<Field>` is for.

**No inline `<script>` or `<style>` in served HTML.** The app-wide CSP is
`script-src 'self'` with no nonces or hashes, which only works because there's
nothing inline to allow. Pass data to client code through `data-` attributes,
not `define:vars`; keep CSS in files Astro bundles (`inlineStylesheets` is
`"never"`), and put anything dynamic in a `style` attribute. `style-src-attr`
is the only inline concession. See [docs/auth.md](docs/auth.md#framing-and-headers).

**Never render stored content as markup.** Rich text is a validated JSON
document, re-validated on read, rendered by our own escaping renderer. Uploaded
file types come from magic bytes, not filenames.

**`ENABLE_DEV_TENANT_HEADER` gates the dev-only hooks** (`X-Dev-Chapter-Slug`,
`/api/test/last-token`, magic-link token capture). It must never appear in
`wrangler.jsonc` for any deployed environment.

## Where things go

| Adding…                 | Goes in                                                                |
| ----------------------- | ---------------------------------------------------------------------- |
| SQL                     | `src/lib/db/<table>.ts` — nowhere else                                 |
| A row shape             | `src/lib/db/types.ts`, mirroring the `CHECK` constraint                |
| A write path            | `src/actions/`, per-field capabilities in the `changes` callback       |
| A new permission        | `src/lib/rbac/capabilities.ts`, a role that holds it, the checks       |
| A chapter setting       | A column, `ChapterDesignUpdate`, the action, the Design form           |
| Domain logic            | `src/lib/<area>/`, keeping D1 access in `lib/db`                       |
| A chapter page          | `src/pages/` + `CHAPTER_NAV` in `src/lib/chapters/publicPages.ts`      |
| A calendar feed         | `src/lib/events/icsFeed.ts` — one VEVENT per event, carrying its RRULE |
| A global admin page     | `src/pages/global/admin/` + `GLOBAL_PAGE_PATHS` in `src/middleware.ts` |
| Visual changes          | `src/theme/tokens.css` and `src/theme/components/`                     |
| A form control          | `src/theme/components/field.css` — one skin, every control wears it    |
| A labelled field        | `<Field>`, in a `<FieldRow>` if it shares a line                       |
| A sometimes-asked field | `<Reveal>`, naming the control it follows — closed means disabled      |
| User-facing copy        | Follow [docs/design-system.md](docs/design-system.md#7-words)          |
| A chapter accent        | `src/theme/palette.ts` — one entry, three values                       |
| A schema change         | A new numbered file in `migrations/`, explaining why                   |

## Testing expectations

- Pure logic → `tests/unit/`.
- Anything touching D1, cookies, capabilities or an API route →
  `tests/integration/` (real workerd, real migrated D1).
- Security fixes get an integration regression test. Always.
- E2E is serial and slow; add there only for genuine cross-page journeys.

## Gotchas that have bitten before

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
- The no-JS rich-text textarea holds a _flattened_ document — only write it back
  when it differs from what was rendered into it, or saving an unrelated setting
  destroys the formatting.
- `wrangler.jsonc`'s `vars`, `d1_databases` and `r2_buckets` are
  non-inheritable: every environment must restate them in full.
- The top-level `wrangler.jsonc` config is the _local_ environment and
  deliberately isn't named `local-chapter-sites`, so a stray `wrangler deploy`
  can't overwrite production.

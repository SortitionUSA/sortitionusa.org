# Architecture

One Astro app, one Worker, many sites. This document covers how a request
becomes a tenant-scoped page, how the code is layered, and how media and
events work. Auth has its own documents ([auth.md](auth.md), [rbac.md](rbac.md)), as does the
schema ([data-model.md](data-model.md)).

## Multi-tenancy

The request's `Host` header decides the tenant (`src/lib/tenant/resolve.ts`):

| Tenant      | Host                                  | Meaning                             |
| ----------- | ------------------------------------- | ----------------------------------- |
| `global`    | `accounts.<root domain>`              | The accounts host: sign-in for all  |
| `chapter`   | `<slug>.<root domain>`                | One chapter, loaded from `chapters` |
| `not_found` | an unknown slug under the root domain | Renders the not-found page (404)    |

A host that isn't under the root domain at all never gets that far: the
middleware asks `isServableHost()` first and answers a flat **404** — "not our
site", as distinct from `not_found`'s "no chapter by that name". On any other
hostname — a `workers.dev` preview URL, say — `ROOT_DOMAIN` still names the
real domain, so the app would build its cross-tenant redirects and cookie
scopes for a domain the visitor isn't on.

`ROOT_DOMAIN`, `GLOBAL_ADMIN_SUBDOMAIN` and, on a branch preview,
`PREVIEW_HOST_PREFIX` are wrangler vars, so the same code serves every
environment. `localhost` is the one carve-out: off the root domain, its
leftmost label still stands in for a subdomain (`dc.localhost:4321`), and no
deployed hostname can end in `.localhost`.

The apex (`sortitionusa.org`) is **not** routed to this Worker — it is the main
website ([apps/website](../../website/)); see the route patterns in
`wrangler.jsonc`. Where the website is differs by environment (a preview's is
its branch's own website preview, not its root domain), so every link to it
reads `WEBSITE_ORIGIN` through `locals.origins.website()`.

Adding a chapter takes no deploy: create it as a global admin (Add a chapter, on
the main website's `/admin/chapters`), and publish it there once its chair has
filled in its settings. The zone's proxied wildcard
DNS record already covers its subdomain ([environments.md](environments.md#5-dns)).

The website signs in through this Worker too. It holds a session of its own,
host-only, in the same `sessions` table, made by the same handoff a chapter
redeems and kept in step by the same alignment ([auth.md](auth.md)); the code
both run is `packages/accounts`. The global admin and `/join` are the website's
pages, and the accounts host only signs people in.

### Isolation

Tenancy is enforced at every layer that touches tenant data, not just at the
edge:

- **Sessions are host-scoped.** A session row records the `host` it was issued
  for and is only valid there; the cookie carries no `Domain`. Crossing
  subdomains requires an explicit handoff (see [auth.md](auth.md)).
- **Media is prefix-scoped.** `/media/<key>` refuses any key that isn't under
  the requesting chapter's `chapters/<slug>/` prefix. Serving one chapter's
  uploads from another's origin would make a single malicious upload stored XSS
  against every tenant.
- **Actions resolve the chapter from `locals.tenant`**, never from input.
  `requireChapterCapability` returns the chapter row, so handlers can't
  accidentally operate cross-tenant.
- **Chapter-scoped lookups take the chapter id in the `WHERE` clause** — e.g.
  cancelling an event or deciding a membership request — so guessing another
  chapter's row id achieves nothing.

## The request lifecycle

`src/middleware.ts` runs on every request and is the only place that populates
`Astro.locals`:

1. **Resolve the tenant** from `Host` → `locals.tenant`, and the origins of
   the other sites → `locals.origins`.
2. **Load the session** from the session cookie, validated against the current
   host, with a sliding refresh in `waitUntil` → `locals.user`.
3. **Load the user's role grants** → `locals.roles`. An anonymous request to
   `/_actions/` gets a 404 here, so a validation error can't confirm an
   action's name.
4. **Route by tenant kind:**
   - `not_found` → `next("/404")`
   - `global` → `/`, `/login` and `/signup` are rewritten to their
     `src/pages/global/*` counterparts; `/join` and `/admin…` redirect to the
     main website; everything else (API routes, media, actions) passes through
     and branches on `locals.tenant` itself.
   - `chapter` → **session alignment**: if the accounts host has logged in or out since this chapter
     last checked, the request is bounced there and back (see
     [auth.md](auth.md#crossing-subdomains-session-alignment)).

     Every published chapter's home is public; an unpublished one's is a 403
     to anyone but its own people and the global admins
     ([data-model.md](data-model.md#chapters)). Its other pages each check who
     may read them. Requests that aren't pages (`/api/`, `/media/`, `/photos/`,
     `/_actions/`, `/_astro/`, `/_image`) answer for themselves. Two of those
     sit outside every session check because the client is Google rather than
     a browser: `/api/events/feed.ics` (anyone's) and
     `/api/events/feed/<token>.ics` (one person's own, re-checked against
     their roles on every fetch).

   A page refused with a 403 is answered by `next("/403")` instead of its plain
   text. A page that doesn't exist for this visitor returns a 404 with no body,
   which Astro answers with `src/pages/404.astro`, and one that throws gets
   `500.astro`. API routes, media and actions keep their plain-text errors.

5. **Apply the security headers** to whatever comes back — the app-wide CSP,
   `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` and
   `Cross-Origin-Opener-Policy` (HSTS is set at the Cloudflare edge). Applied
   per header, only where the response didn't set it itself. See
   [auth.md](auth.md#framing-and-headers).

Two details worth knowing before editing it:

- Rewrites use `next(path)`, not `context.rewrite(path)`. `rewrite()` restarts
  the pipeline and skips Astro's action middleware, so a form POST to a
  rewritten page would re-render it without running its action. The query
  string must be carried across too, or `?_action=` is lost.
- Every branch funnels through one wrapper in `onRequest`, so a new early
  return can't ship without the security headers. Responses Astro produces
  _ahead_ of user middleware (its origin-check 403), and the 500 page when
  the middleware itself throws, are outside that guarantee; they carry no authenticated content.

## Layering

```
pages/ + actions/     request handling, capability checks, redirects
   ↓
lib/<area>/, packages/accounts' {auth,rbac,accounts,chapters,oidc}/
                      domain logic
   ↓
lib/db/*, packages/accounts' db/*
                      one module per table, hand-written SQL, returns typed rows
   ↓
D1
```

Rules that hold throughout:

- `db/*` is where SQL lives: packages/accounts' for every table the main
  website shares, `src/lib/db/` for the two only chapters reads (events and
  calendar feeds). Row types are in `packages/accounts/src/db/types.ts`.
- Bindings are read via `import { env } from "cloudflare:workers"`, not from
  `locals`. Actions go through the `db()` / `bucket()` helpers in
  `src/actions/_shared.ts`.
- Ids are `crypto.randomUUID()` (`packages/accounts/src/ids.ts`). Timestamps
  are SQLite `datetime('now')` strings, computed SQL-side — a JS
  `toISOString()` value sorts _above_ every stored timestamp, which would
  quietly make expired tokens look valid.

## Mutations: Astro actions

Every write goes through an action in `src/actions/`, built with a wrapper from
`_shared.ts` that takes the capability as a required argument:

```ts
export const cancel = defineChapterAction("chapter.events.cancel", { … });
```

Capabilities are narrow — one names one action — so a handler that does several
separable things names each one, and a list means _and_
(`defineChapterAction(["chapter.roles.grant", "chapter.roles.revoke"], …)`). A
capability needed on only one branch is checked there:
`decideMembership` asks `chapter.roles.grant` on approval and not on denial.

A form is the awkward case: it posts every field it renders, so checking it as
one thing charges the widest of its capabilities for touching any of it.
`defineChapterUpdateAction` takes a `changes` callback that pairs each field
with the capability changing it needs, checks the ones the submission actually
changes before the handler runs, and hands the handler the authorized update:

```ts
export const saveBasics = defineChapterUpdateAction("chapter.design.view", {
  input: FORM,
  changes: (input, chapter) => designChanges(chapter, { … }),
  handler: async (input, context, chapter, update) => {
    await updateChapterDesign(db(context), chapter.id, update);
  },
});
```

See [rbac.md](rbac.md#change-scoped-checks).

Someone's own account is edited on the main website's `/account`, whose actions
use that app's `defineUserAction`, the one wrapper without a capability. No
permission describes "may edit your own name" — every signed-in user
has it, on every host — so the guard is structural: the authenticated user
arrives as a handler argument, and nothing in the input can name a different
account.

All actions are `accept: "form"` because they're driven by plain
`<form method="POST">` elements; without it, Astro builds a JSON-only handler
that rejects `FormData`. Two form-handling gotchas the code works around:

- A blank form field arrives as `null` unless the _outermost_ validator is
  `.optional()`, so text fields use `.nullish().transform(v => v ?? "")`.
  Without this, clearing a field fails validation and the save does nothing.
- Astro only coerces a field to a number when the unwrapped validator is a
  `ZodNumber`. A union of numeric literals receives the raw string and always
  fails, so `durationMinutes` is a plain number schema with its allowed values
  checked in the handler.

`security.checkOrigin` is on (`astro.config.mjs`), so POSTs are origin-checked.
GET routes are not, which is why the login flows have their own confirmation
step — see [auth.md](auth.md).

## Stored text

Everything a chapter or a person writes is rendered as text, escaped by Astro;
links are re-validated on read ([data-model.md](data-model.md#chapters)).

A chapter's description and membership text are formatted: bold, italic, links,
headings and lists. Each is stored as a JSON document, never as HTML.
The ProseMirror schema in `packages/astro/src/richtext/schema.ts` is the one
list of the nodes, marks and link schemes there are: a document is checked
against it on write and again on read, `<RichText>` draws the elements it names,
and the editor edits by it. A value that isn't a document is read as
plain text, which is what the columns held before formatting and what the form
posts with no script running. A calendar feed takes the words alone.

## Media

Every object in the chapter-media bucket (`CHAPTER_MEDIA`) lives under
`chapters/<slug>/`, and the segment after the slug is its **placement** — the
thing that decides who may read it (`src/lib/r2/keys.ts`):

| Placement                  | Read by                           | Cache-Control          |
| -------------------------- | --------------------------------- | ---------------------- |
| `chapters/<slug>/public/`  | anyone, always                    | `public, max-age=3600` |
| `chapters/<slug>/content/` | anyone, always                    | `public, max-age=3600` |
| `chapters/<slug>/members/` | anyone with a role in the chapter | `private, no-store`    |

What is a chapter's members' alone goes under `members/`. A key under the
chapter prefix but outside these placements is refused: an object whose access
rules we can't name is one we don't serve.

The logo is at `public/logos/<uuid>.<ext>`, the favicon at
`public/favicons/<uuid>.<ext>`, and gallery photos at
`members/gallery/<uuid>.<ext>`, listed in `chapter_photos`. Nothing new is
written under `content/`.

- The extension comes from **server-side magic-byte detection**
  (packages/accounts' `accounts/imageType.ts`), never the uploaded filename:
  PNG, JPEG, WebP and
  GIF only. The server refuses a logo over 512 KB, a favicon over 128 KB or a
  gallery photo over 960 KB (`src/lib/r2/upload.ts`).
- Reads go through `src/pages/media/[...key].ts`, which enforces the prefix
  and the placement, hides members-only content from non-members (404, not
  403), and builds its response with `src/lib/r2/serve.ts`: only the validated
  image types inline, anything else forced to download, `nosniff`, and private
  assets `no-store` so no shared cache holds them. Placement decides _who_ may
  read an object, never _how_ it is served.

### Account photos

A person's photo is not a chapter's: it lives in the shared people-media
bucket (`PEOPLE_MEDIA`), named by `users.photo_key`, and is served at
`/photos/<key>` on every host, since the same avatar shows everywhere. The two
key shapes, which of them chapters may delete, and why serving them on every
host is safe are in `packages/accounts/src/accounts/photos.ts` and
`src/pages/photos/[...key].ts`, which serves through the same
`src/lib/r2/serve.ts`.

An upload is unlisted rather than private — anyone with the URL can see it,
which `/account` says — because a portrait is an `<img>` on pages anyone may
open. Who a page shows it to is the person's choice
([data-model.md](data-model.md#who-sees-what-of-a-person)). `<Portrait>` and
`<Person>` (packages/astro, shared with the website) draw the photo, else the
handle's initials, else a Lotty Dot, which also stands for a photo the reader
may not see. Initials come from the handle alone (`displayNameOf`): never the
private first and last name, never the address.

The main website's `/account` shrinks a photo in the browser to 512 pixels on
its longer side before sending it (packages/astro's
`components/photoResize.client.ts`), and the server
refuses an account photo over 512 KB, which is all a browser without JavaScript
gets. That is what is stored; a portrait doesn't show it as it is. It loads it
through Cloudflare's image transformations, `/cdn-cgi/image/<options>/<path>`,
cropped square and shrunk to about twice the size it's drawn at (`portraitSrc`
in packages/astro's `components/portrait.ts`), because a browser shrinking a
512-pixel photo to 40 does it poorly — Chrome under `object-fit: cover` all but
drops its smoothing. Every zone we serve from has them switched
on, and the top level of `wrangler.jsonc` switches on wrangler's local stand-in,
which answers `/cdn-cgi/` only on `localhost` and `*.localhost` — where the dev
servers and the e2e suite both are.

Astro's `<Image />` is not used and the adapter's image service is
`passthrough`: nothing is resized at build, and the Images binding is not
provisioned.

## Events and recurrence

Events store **wall-clock** date and time plus the chapter's IANA timezone;
nothing is stored in UTC. `src/lib/events/occurrences.ts` expands a stored
event into occurrences at read time (no materialised occurrence rows):

- `none`, `monthly` or `quarterly` recurrence,
- on the start date's day of the month (1–28), the Nth or last weekday, or the
  last day of the month,
- an optional end date, capped at 24 expanded occurrences.

Conversion to UTC uses `Intl.DateTimeFormat` to find the zone offset _at that
instant_, so occurrences either side of a DST boundary keep their wall-clock
time. The zone is the chapter's, chosen on `/settings` from the allow-list in
`src/lib/time/timezones.ts` — which is also what the pages format occurrences
with, since a `Date` rendered without an explicit zone comes out in the
Worker's, i.e. UTC.

`src/lib/events/ics.ts` builds a single-occurrence `.ics`; its route widens
the search window by a day on each side, since a wall-clock occurrence
converted to UTC can land outside the matching UTC calendar day. The calendar
feeds (`src/lib/events/icsFeed.ts`) publish one VEVENT per event with its
RRULE (`src/lib/events/rrule.ts`); the rules that keep those honest are in
[CLAUDE.md](../CLAUDE.md#rules-that-are-load-bearing).

## Theming

Every visual value is a token from a skin in `packages/skins`, rendered into
`/skins/<skin>/skin.css` (prerendered from `src/pages/skins/`); the
[design system](../../../docs/design-system.md) says how. The primitives are
`packages/astro/src/components/`; `src/theme/components/` holds what only
chapters draws. A chapter chooses one accent from `src/theme/palette.ts`
(`chapters.theme_accent_key`), which `src/layouts/document.ts` applies by
repointing `--color-accent` and its companions on `<html>`. See
[design-system.md](design-system.md).

## Environments

`wrangler.jsonc` defines `staging`, `preview` and `production`; its top level
is the local environment and deploys nothing. `vars`, `d1_databases` and
`r2_buckets` are non-inheritable in Wrangler and must be restated in full per
environment. The build (not the deploy) selects the environment via
`CLOUDFLARE_ENV`. Full setup is in [environments.md](environments.md).

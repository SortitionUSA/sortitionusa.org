# Architecture

One Astro app, one Worker, many sites. This document covers how a request
becomes a tenant-scoped page, how the code is layered, and how content, media
and events work. Auth has its own document ([auth.md](auth.md)), as does the
schema ([data-model.md](data-model.md)).

## Multi-tenancy

There are exactly two kinds of tenant, decided by the request's `Host` header
in `src/lib/tenant/resolve.ts`:

| Tenant      | Host                                  | Meaning                             |
| ----------- | ------------------------------------- | ----------------------------------- |
| `global`    | `accounts.<root domain>`              | The accounts host: sign-in for all  |
| `chapter`   | `<slug>.<root domain>`                | One chapter, loaded from `chapters` |
| `not_found` | an unknown slug under the root domain | Renders `/tenant-unavailable`       |

A host that isn't under the root domain at all never gets that far. The
middleware asks `isServableHost()` first and answers a flat **404** — "not our
site", as distinct from `not_found`'s "no chapter by that name". This is what
keeps the app off hostnames nobody routed to it: Cloudflare mints a preview URL
for every deployed version (`<hash>-<worker>.<subdomain>.workers.dev`), and on
one of those `ROOT_DOMAIN` still names production, so anything served there
would build its cross-tenant redirects and cookie scopes for a domain the
visitor isn't on. The resolver used to read the leftmost label of any hostname
as a slug, which meant `dc.<anything>` served the DC chapter.

`ROOT_DOMAIN` and `GLOBAL_ADMIN_SUBDOMAIN` are wrangler vars, so the same code
serves `sortitionusa.org`, `sortitionusa.dev` and, in development,
`sortitionusa.localhost`. `localhost` is the one carve-out from the rule above —
off the root domain, the leftmost label still stands in for a subdomain there,
which is what makes `dc.localhost:4321` work too, and no deployed hostname can
end in `.localhost`.

The apex (`sortitionusa.org`) is deliberately **not** routed to this Worker —
it is the main website ([apps/website](../../website/)). See the route patterns in
`wrangler.jsonc`. Where the website is differs by environment — a preview's is
its branch's own website preview, `<prefix>www` on the previews zone, not its
root domain — so every link to it reads `WEBSITE_ORIGIN`, set per environment
in `wrangler.jsonc`, through `locals.origins.website()`.

Adding a chapter is two steps and no deploy: create it as the global admin (Add a
chapter, on the main website's `/chapters`), then add a proxied DNS record for its
subdomain.

The website signs in through this Worker too. It holds a session of its own,
host-only, in the same `sessions` table, made by the same handoff a chapter
redeems and kept in step by the same alignment ([auth.md](auth.md)); the code
both run is `packages/accounts`. So the global admin and `/join` are the
website's pages, and the accounts host is left only signing people in.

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
- **Chapter-scoped lookups take the chapter id in the WHERE clause** — e.g.
  cancelling an event or deciding a membership request — so guessing another
  chapter's row id achieves nothing.

## The request lifecycle

`src/middleware.ts` runs on every request and is the only place that populates
`Astro.locals`:

1. **Resolve the tenant** from `Host` (or, in dev/e2e only, the
   `X-Dev-Chapter-Slug` header behind `ENABLE_DEV_TENANT_HEADER`) →
   `locals.tenant`.
2. **Load the session** from the `session` cookie, validated against the
   current host, with a sliding refresh performed in `waitUntil` →
   `locals.user`.
3. **Load the user's role grants** → `locals.roles`.
4. **Route by tenant kind:**
   - `not_found` → `next("/tenant-unavailable")`
   - `global` → the global page paths (`/`, `/login`, `/signup`) are
     rewritten to their `src/pages/global/*` counterparts; `/join`, `/admin`
     and everything under it, the main website's now, redirect there; and
     everything else (API routes, media, actions) passes through and branches
     on `locals.tenant` itself.
   - `chapter` → first, **session alignment**: if the accounts host has logged
     in or out since this chapter last checked, the request is bounced there
     and back (see [auth.md](auth.md#crossing-subdomains-session-alignment)).
     Then a members-only chapter redirects visitors with no role there to
     `/login`. The rule is **default-deny**: every page is closed except the
     handful in `ANONYMOUS_CHAPTER_PAGES`
     ([`src/lib/chapters/publicPages.ts`](../src/lib/chapters/publicPages.ts)),
     which are the ways a visitor stops being anonymous — `/login`,
     `/signup`, `/signup/pending`, `/tenant-unavailable`. Requests that
     aren't pages (`/api/`, `/media/`, `/_actions/`, `/_astro/`, `/_image`)
     answer for themselves and are left alone.

     The inverse — listing the pages to close — reads as the same rule and
     behaves as its opposite, because a page nobody listed is public. That is
     how `/about/` came to serve a closed chapter's About page to anyone who
     appended a slash.
     Two paths under `/api/events/` deliberately sit outside every session
     check, because the client is Google rather than a browser:
     `feed.ics` (a `public` chapter only; 404 on a members-only one) and
     `feed/<token>.ics` (one person's own, authorized by the token and
     re-checked against their role on every fetch). See migration 0009.

5. **Apply the security headers** to whatever comes back — the app-wide CSP,
   `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` and
   `Cross-Origin-Opener-Policy` (HSTS is set at the Cloudflare edge, not here).
   Applied per header, and only where the response didn't set it itself. See
   [auth.md](auth.md#framing-and-headers).

Two details worth knowing before editing it:

- Rewrites use `next(path)`, not `context.rewrite(path)`. `rewrite()` restarts
  the pipeline and skips Astro's action middleware, which would make every
  global-admin form POST silently re-render the page instead of running its
  action. The query string must be carried across too, or `?_action=` is lost.
- Every branch funnels through one wrapper in `onRequest`, so a new early
  return can't ship without the framing policy. Responses Astro produces
  _ahead_ of user middleware (its origin-check 403, framework error pages) are
  outside that guarantee; they carry no authenticated content.

## Layering

```
pages/ + actions/     request handling, capability checks, redirects
   ↓
lib/{auth,events,richtext,r2,tenant}/, packages/accounts' {auth,rbac,accounts}/
                      domain logic, no D1 access of its own
   ↓
lib/db/*, packages/accounts' db/*
                      one module per table, hand-written SQL, returns typed rows
   ↓
D1
```

Rules that hold throughout:

- `db/*` is the only place SQL lives: packages/accounts' for every table the
  main website shares, `lib/db/*` for the few only chapters reads (events,
  calendar feeds, magic links). Row types are in
  `packages/accounts/src/db/types.ts`.
- Bindings are read via `import { env } from "cloudflare:workers"`, not from
  `locals` — that's what this adapter version supports. Actions go through the
  `db()` / `bucket()` helpers in `src/actions/_shared.ts`.
- Ids are `crypto.randomUUID()` (`packages/accounts/src/ids.ts`). Timestamps are SQLite
  `datetime('now')` strings, computed SQL-side so they compare correctly
  against each other — a JS `toISOString()` value sorts _above_ every stored
  timestamp, which would quietly make expired tokens look valid.

## Mutations: Astro actions

Every write goes through an action in `src/actions/` and every action starts
with a capability check:

```ts
const chapter = requireChapterCapability(context, "chapter.events.create");
```

Capabilities are narrow — one names one action — so a handler that does several
separable things names each one, and the check is _and_:

```ts
requireChapterCapability(context, ["chapter.membership.requests.decide", "chapter.roles.grant"]);
```

A form is the awkward case: it posts every field it renders, so checking it as
one thing charges the widest of its capabilities for touching any of it.
`defineChapterUpdateAction` takes a `changes` callback that pairs each field
with the capability changing it needs, checks the ones the submission actually
changes before the handler runs, and hands the handler the authorized update:

```ts
export const updateSettings = defineChapterUpdateAction("chapter.design.view", {
  input: FORM,
  changes: (input, chapter) => designChanges(chapter /* … */),
  handler: async (input, context, chapter, update) => {
    await updateChapterDesign(db(context), chapter.id, update);
  },
});
```

See [auth.md](auth.md#change-scoped-checks).

`defineUserAction` is the one wrapper without a capability, used by
`/account`'s actions (`account.updateProfile`, `account.updateTeams` and the
rest). There is no permission that would describe "may edit
your own name" — every signed-in user has it, on every host, role or no role —
so the guard is structural instead: the authenticated user arrives as a handler
argument the same way the authorized chapter does, and nothing in the input can
name a different account.

All actions are `accept: "form"` because they're driven by plain
`<form method="POST">` elements — without it, `defineAction` builds a JSON-only
handler that rejects `FormData` outright. Two form-handling gotchas the code
works around:

- A blank form field arrives as `null` unless the _outermost_ validator is
  `.optional()`, so text fields use `.nullish().transform(v => v ?? "")`.
  Without this, clearing a field fails validation and the whole save silently
  does nothing.
- Astro only coerces a field to a number when the unwrapped validator is a
  `ZodNumber`. A union of numeric literals receives the raw string and always
  fails, so `recurrenceOrdinal` is a plain number schema with its allowed
  values checked in the handler.

`security.checkOrigin` is on (`astro.config.mjs`), so POSTs are origin-checked.
GET routes are not, which is why the login flows have their own confirmation
step — see [auth.md](auth.md).

## Content: rich text

Chapter meeting-location content is stored as a **validated JSON document**,
not HTML (`chapters.meeting_location_doc`). Migration `0002` replaced the old
raw-HTML column precisely because anyone with `chapter.content.edit` could
inject script into every visitor's page.

- `lib/richtext/schema.ts` defines the allow-list — paragraphs, headings,
  bullet/ordered lists, blockquotes, hard breaks, and `strong` / `em` / `link`
  marks, with an href scheme allow-list and a 32 KB document cap.
- `lib/richtext/render.ts` builds the HTML itself and escapes every text value.
  Nothing from the database is ever passed through as markup.
- Documents are **re-validated on read**, not just on write, so a row written
  by an older build or edited directly in the database still can't inject
  markup.
- `lib/richtext/editor.client.ts` mounts the ProseMirror editor over a
  textarea. Without JS, the textarea is a plain-text fallback: the server
  converts it to a document (escaping any markup it contains) and — crucially —
  only writes it back when it differs from the flattened rendering it was
  seeded with, so saving an unrelated setting doesn't destroy every heading and
  link on the page.

## Media

Every object in R2 lives under `chapters/<slug>/`, and the segment after the
slug is its **placement** — the thing that decides who may read it
(`lib/r2/keys.ts`):

| Placement                  | Read by                            | Cache-Control                         |
| -------------------------- | ---------------------------------- | ------------------------------------- |
| `chapters/<slug>/public/`  | anyone, always                     | `public, max-age=3600`                |
| `chapters/<slug>/content/` | follows the chapter's `visibility` | `private, no-store` when members-only |
| `chapters/<slug>/members/` | anyone with a role in the chapter  | `private, no-store`                   |

The split exists because a `members_only` chapter still has to render its own
login page to someone who isn't a member yet. Gating a logo, favicon or
link-preview image on membership makes the chapter unrenderable to exactly the
person it is asking to sign in — so identity assets go under `public/` and
everything that reveals what the chapter does or who is in it goes under
`content/`, or under `members/` when it is its members' alone even on a public
chapter. A key under the chapter prefix but outside these placements is
refused: an object whose access rules we can't name is one we don't serve.

The logo is at `chapters/<slug>/public/logos/<uuid>.<ext>`, the favicon
beside it under `favicons/`, and the gallery's
photos at `chapters/<slug>/members/gallery/<uuid>.<ext>`, listed in
`chapter_photos`. A chapter's old group photo is in its gallery, at the
`content/photos/` key it already had.

- The extension comes from **server-side magic-byte detection**
  (`lib/r2/imageType.ts`), never the uploaded filename. PNG, JPEG, WebP and GIF
  only. The browser shrinks what it can before sending (below), and the server
  refuses a logo over 512 KB, a favicon over 128 KB or a gallery photo over
  960 KB
  (`lib/r2/upload.ts`).
- Reads go through `src/pages/media/[...key].ts`, which enforces the chapter
  prefix and the placement, hides members-only content from non-members (404,
  not 403), serves only the validated content types inline and forces anything
  else to download, sets `X-Content-Type-Options: nosniff`, and marks private
  assets `no-store` so no shared cache holds them. Placement decides _who_ may
  read an object, never _how_ it is served: a `public/` asset gets exactly the
  same hardening.

### Account photos

A person's photo is not a chapter's: it lives in the shared people-media
bucket (`PEOPLE_MEDIA`), named by `users.photo_key`, and is served at
`/photos/<key>` on every host, since the same avatar shows everywhere. The
two key shapes, which of them chapters may delete, and why serving them on
every host is safe are in `packages/accounts/src/accounts/photos.ts` and
`src/pages/photos/[...key].ts`. Both routes build their response with
`lib/r2/serve.ts`, so an image is served one way whoever may read it.

An upload is unlisted rather than private — anyone with the URL can see it,
which `/account` says — because a co-chair's photo is on a public page.
`<Portrait>` (packages/astro, the same one the website's people and co-chairs
use) draws the photo on a logo dot, else the public name's initials, else a
plain figure, and `theme/components/Person.astro` puts one beside a
name. Initials come from the public name alone (`displayNameOf`): never the
private first and last name, never the address.

With no image service to resize one, `/account` shrinks a photo in the
browser before it is sent, to 512 pixels on its longer side
(`lib/accounts/photoResize.client.ts`), and the server refuses an account
photo over 512 KB, which is all a browser without JavaScript gets.

Astro's `<Image />` is not used and the adapter's image service is set to
`passthrough`, deliberately: Cloudflare Images is a paid product and there's no
reason to provision a binding for it.

## Events and recurrence

Events store **wall-clock** date and time plus the chapter's IANA timezone;
nothing is stored in UTC. `lib/events/occurrences.ts` expands a stored event
into concrete occurrences at read time (no materialised occurrence rows),
supporting:

- `none`, `monthly`, `quarterly` recurrence,
- anchored either to the day-of-month (clamped at month end) or to the Nth /
  last weekday of the month,
- an optional end date, capped at 24 expanded occurrences.

Conversion to UTC uses `Intl.DateTimeFormat` to find the zone offset _at that
instant_, so occurrences either side of a DST boundary keep their wall-clock
time. The zone is the chapter's, set on the admin page from the allow-list in
`lib/time/timezones.ts` — which is also what the pages format occurrences
with, since a `Date` rendered without an explicit zone comes out in the
Worker's, i.e. UTC.

`lib/events/ics.ts` builds a single-occurrence `.ics`; the route widens its
search window by a day on each side, since a wall-clock occurrence converted
to UTC can land outside the matching UTC calendar day.

## Theming

Every visual value is a token from a skin in `packages/skins`, rendered into
`/skins/<skin>/skin.css` (prerendered from `src/pages/skins/`); the
[design system](../../../docs/design-system.md) says how.
`src/theme/components/` holds the primitives. Chapters choose one accent from
`src/theme/palette.ts` (`chapters.theme_accent_key`) — one of the skin's color
groups — which `layouts/document.ts` applies by repointing `--color-accent` and its
companions on `<html>`. See [design-system.md](design-system.md).

## Environments

`wrangler.jsonc` defines `staging` and `production`; its top level is the local
environment and deploys nothing. `vars`, `d1_databases` and `r2_buckets` are
non-inheritable in Wrangler and must be restated in full per environment. The
build (not the deploy) selects the environment via `CLOUDFLARE_ENV`. Full setup
lives in [environments.md](environments.md).

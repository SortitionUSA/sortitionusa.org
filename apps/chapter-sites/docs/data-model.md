# Data model

D1 (SQLite). Schema lives in `migrations/`; typed row shapes in
`src/lib/db/types.ts`; all SQL in `src/lib/db/*.ts`, one module per table.

## Tables

### `chapters`

One row per chapter site. `slug` is the subdomain and is unique.

| Column                        | Notes                                                                 |
| ----------------------------- | --------------------------------------------------------------------- |
| `slug`                        | Subdomain label; also the R2 key prefix                               |
| `display_name`, `description` | Shown on the home page                                                |
| `group_photo_key`             | R2 key under `chapters/<slug>/content/`, or NULL                      |
| `timezone`                    | IANA zone; events are wall-clock in it (see below)                    |
| `accepting_members`           | Gates `/signup` entirely (404s when off)                              |
| `requires_approval`           | Sign-ups become `membership_requests` instead of members              |
| `visibility`                  | `public` \| `members_only` — gates `/`, `/location`, `content/` media |
| `meeting_location_doc`        | Validated rich-text JSON document (never HTML)                        |
| `theme_accent_key`            | Key into `src/theme/palette.ts`                                       |
| `status`                      | `active` \| `removed` — removal is soft                               |

`timezone` carries no `CHECK`, unlike its neighbours. The valid ids are ICU's
and they move with every tzdata release, so a frozen `IN (...)` list in a
migration would go stale unnoticed. `src/lib/time/timezones.ts` holds the
allow-list instead: the Design form renders it, the action validates against
it, and the read path resolves a stored id through ICU before use so a row
that somehow fell outside it degrades to the default rather than throwing
mid-render.

### `users`

`id`, unique `email`, `created_at`, `last_login_at`. Nothing else — there is no
password, no profile. Rows are created on demand (`findOrCreateUser`) when
someone signs up or is granted a role by email.

### `user_roles`

`(user_id, chapter_id, role)`, where `chapter_id IS NULL` means a global grant.

SQLite doesn't dedupe NULLs in a plain `UNIQUE` index, so global and
chapter-scoped grants get **two partial unique indexes** rather than one
composite. Roles are `admin` / `coordinator` / `editor` / `member`; see
[auth.md](auth.md) for what each can do.

### `membership_requests`

Pending join requests for chapters with `requires_approval`. A partial unique
index allows only one _open_ request per user per chapter, while keeping the
history of decided ones.

### `events`

Wall-clock `start_date` + `start_time` in the chapter's timezone, plus
`duration_minutes`. Recurrence is described, never materialised — occurrences
are expanded at read time by `src/lib/events/occurrences.ts`:

- `recurrence_type`: `none` | `monthly` | `quarterly`
- `recurrence_anchor`: `date` (same day-of-month, clamped at month end) or
  `weekday` (the Nth or last weekday, per `recurrence_weekday` 0–6 and
  `recurrence_ordinal` 1–4 or −1)
- `recurrence_end_date`: optional stop
- `location_type`: `custom` (uses `location_text`) or `meeting_location`
  (points at the chapter's location page)
- `status`: `active` | `canceled` — cancellation is soft

### Credential tables

All four store `sha256(raw token)` as the primary key; the raw value only ever
exists in a cookie, an email, or a URL.

| Table                 | Purpose                                                                      |
| --------------------- | ---------------------------------------------------------------------------- |
| `sessions`            | Host-scoped login sessions. `host` is compared on every load                 |
| `magic_link_tokens`   | Login/signup links. `purpose`, optional `chapter_id`, `consumed_at`          |
| `sso_handoff_tokens`  | 60s cross-subdomain handoffs, bound to a browser via `browser_nonce`         |
| `remembered_browsers` | Marks a browser as having completed a login as a user; waives a confirmation |

### `dev_magic_link_debug`

Test-only. Written only when `ENABLE_DEV_TENANT_HEADER=true`, which no deployed
environment sets. Holds the raw magic-link token so e2e tests can complete a
login without an email provider. Its read route 404s unconditionally when the
flag is unset.

## Conventions

- **Ids are UUIDs** (`crypto.randomUUID()` via `src/lib/ids.ts`), generated in
  application code rather than by the database.
- **Timestamps are SQLite `datetime('now')` strings** (`YYYY-MM-DD HH:MM:SS`),
  computed SQL-side. Don't bind a JS `toISOString()` value into a timestamp
  comparison: its `T` separator sorts above the space in stored values, so an
  expired token would compare as still valid.
- **Enumerations are `CHECK` constraints**, mirrored as TypeScript unions in
  `types.ts`. Change both.
- **Deletions cascade** from `users` and `chapters` to everything that
  references them. User-facing removal is soft (`status = 'removed'` /
  `'canceled'`) — the cascades are for real deletions only.
- **Consumption is a conditional `UPDATE`**, not a read-then-write: tokens are
  consumed with `WHERE id = ? AND consumed_at IS NULL AND expires_at >
datetime('now')` so a double redemption can't slip between the two.

## Migrations

Numbered files in `migrations/`, applied by
`wrangler d1 migrations apply DB`:

| File                           | What it did                                                |
| ------------------------------ | ---------------------------------------------------------- |
| `0001_init.sql`                | Initial schema                                             |
| `0002_rich_text_location.sql`  | Replaced the raw-HTML location column with a JSON document |
| `0003_sso_handoff_nonce.sql`   | Bound handoff tokens to the browser that requested them    |
| `0004_remembered_browsers.sql` | Let a proven browser skip the sign-in confirmation         |

Working rules:

- **Write the reason in the file.** Existing migrations explain what they
  protect against; keep that up.
- **Migrations run before the deploy**, not after — `0002` is not
  backward-compatible, so new code must never run against the old schema.
  Production exports D1 to an artifact first, since D1 has no transactional DDL
  to roll back into.
- **Apply locally with `npm run db:migrate:local`.** The integration suite
  reads `migrations/` directly and applies it to a fresh in-memory D1 per run,
  so a migration that doesn't apply cleanly fails CI.
- New columns on existing tables need a default or nullability that works for
  rows already in flight — `0003` documents exactly why its column is nullable
  and why that isn't a bypass.

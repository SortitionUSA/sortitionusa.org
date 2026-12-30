# Data model

D1 (SQLite), shared with the other projects. Schema lives in
[packages/database/migrations](../../../packages/database/migrations/); typed row shapes in
`packages/accounts/src/db/types.ts`. SQL is one module per table: in
`packages/accounts/src/db/` for every table the main website shares, and in
`src/lib/db/` for the two only chapters reads (`events`, `calendar_feed_tokens`).

`people`, `contact_messages` and `newsletter_confirmations` are the main
website's ([apps/website](../../website/)); each migration says what it holds.
Chapters only reads a linked `people` row's name (`person_name`, below).

## Tables

### `chapters`

One row per chapter site. `slug` is the subdomain and is unique.

| Column               | Notes                                                                                                    |
| -------------------- | -------------------------------------------------------------------------------------------------------- |
| `slug`               | Subdomain label; also the R2 key prefix. Set once, at creation                                           |
| `display_name`       | Shown on the public page                                                                                 |
| `description`        | The same, as formatted text ([architecture.md](architecture.md#stored-text))                             |
| `logo_key`           | R2 key under `chapters/<slug>/public/`, or NULL to show the name                                         |
| `favicon_key`        | The same for its favicon, or NULL to show the skin's                                                     |
| `website`            | Another site of the chapter's own, https only, or `''`                                                   |
| `membership`         | Why to join, formatted text; `''` shows the default (`packages/accounts/src/chapters/membershipText.ts`) |
| `resources`          | JSON list of links and what they are, for the members' page                                              |
| `google_calendar_id` | The Google Calendar the public page shows, or NULL                                                       |
| `luma_calendar_id`   | The Luma calendar shown above it, or NULL                                                                |
| `timezone`           | IANA zone; events are wall-clock in it (see below)                                                       |
| `accepting_members`  | Whether anyone may sign up; off, the chapter is invitation-only                                          |
| `requires_approval`  | Sign-ups become `membership_requests` instead of members                                                 |
| `visibility`         | Unused, to be dropped once no deployed code reads it                                                     |
| `theme_accent_key`   | Key into `src/theme/palette.ts`                                                                          |
| `state_code`         | USPS code, or `''` for "not on the chapter map"                                                          |
| `chapter_level`      | Sortition USA's assessment of the chapter; shades it on the map                                          |
| `scope`, `locality`  | `state` or `local`, and for a local one the place it covers                                              |
| `links`              | JSON list of links to follow it, each public or members-only                                             |
| `published`          | Whether its site is public; `0` for one just added, until a global admin publishes it                    |
| `status`             | `active` \| `removed` — removal is soft                                                                  |

`display_name` can be changed after creation, by whoever holds
`chapter.name.edit` (a chapter's admins, and every global admin); `slug`
cannot. The two-letter USPS codes are kept for state chapters: a state
chapter's slug is its own state's code, and a local chapter's is never any
code USPS Publication 28 gives a place (`locationSlugProblem` in
`packages/accounts/src/chapters/reservedSlugs.ts`), so `ca.` is always
California's chapter. Adding a chapter and the import hold to it. The slug is where the site lives rather than what it is called: the
`Host` header resolves to it and every R2 key carries it, so changing it would
relocate a live site and orphan its uploads.

A chapter's co-chairs are **accounts, never names**: each is one of its
people holding the `chair` role in `user_roles`, made and unmade only with a
chair's position (`setPositionStatements` in
`packages/accounts/src/db/roles.ts`). A copied-in name would keep naming
someone after their account is gone, and would be a second copy of a person
nothing keeps true, so migration 0039 dropped the plain-text form, and 0041
the slot columns that named them on the chapter. A chair renders from the
account's public name alone (below), never from the address. Becoming a chair
gives someone with no public name one, "First L.", from the names on their
account (also `setPositionStatements`).

A chapter a global admin adds starts with `published` off: its site signs people
in and its settings work, but its home, `/signup` and calendars are closed to
anyone without a role there (`canSeeChapter`), and the main website's map, list
and leadership page leave it out, until a global admin publishes it on
`/admin/chapters`. Its logo and favicon are still served, since the log-in page
shows them. An imported chapter starts published: the spreadsheet is of chapters
already running.

Every published chapter has a public page. One with `accepting_members` off is
**invitation-only**: `/signup` is a 404, no page offers to join it, and its
admins and chairs add people by email address on its Members page
(`roles.grant`). It's the "Invitation only" checkbox on `/settings`; a new
chapter is created open. `requires_approval` is beside it, off by default, and
means nothing while the chapter is invitation-only.

`links` is one JSON column rather than a table because the admin page saves
it, and that page's per-field authorization diffs the submission against the
chapter row alone. `packages/accounts/src/chapters/links.ts` is the only
reader: it re-validates every entry on read (https only, a known kind, at most
one of each) and keeps an entry members-only unless it is plainly marked
public, since an invite link to a private group can't be unpublished. The
public page and the footer show members-only links to whoever
`hasChapterAccess` admits. `resources` is stored the same way, for the same
reason, and read only by `packages/accounts/src/chapters/resources.ts`.

`state_code` places the chapter on the chapter map, which the main website
draws. `''` means "not on the map" — a chapter exists from the moment a global
admin creates it, before anyone has said where it is, and can be taken back
off the map without being removed; a nullable column would spell that same
absence twice. Its `CHECK` freezes the 50 states plus D.C., the opposite of
`timezone`'s choice below, for the opposite reason: the states don't move,
and a code the map has no outline for would be a chapter silently drawn
nowhere. `tests/unit/states.spec.ts` keeps the migration's list and the code's
in step. A partial unique index allows one active `state`-scope chapter per
state.

`chapter_level` (`unassessed`, `starting`, `established`, `leading`,
`local_partner`), like `state_code`, `scope` and `locality`, is something a
chapter doesn't set about itself: `chapter.level.edit` and
`chapter.location.edit` are held by global admins and no chapter role, so a
chapter admin sees their level as a badge with no control. It stores
`'unassessed'` rather than `''` because a level is a standing every chapter
has from the start. That keeps the write path honest: every option the form
can submit is non-empty, so a `NULL` reaching the action means the control was
never rendered — exactly what happens for a reader who may not edit it. See
`packages/accounts/src/chapters/levels.ts`.

`timezone` carries no `CHECK`. The valid ids are ICU's and move with every
tzdata release, so a frozen `IN (...)` list would go stale unnoticed.
`src/lib/time/timezones.ts` holds the allow-list instead: the admin page
renders it, the action validates against it, and the read path resolves a
stored id through ICU so a row outside it degrades to the default rather than
throwing mid-render.

### `users`

`id`, unique `email`, `display_name`, `first_name`, `last_name`, `photo_key`,
`photo_visibility`, `handle_visibility`, `bio_visibility`, `show_on_leadership`,
`notify_chapter_changes`, `notify_chapter_roles`, `notify_team_offers`, `bio`, `squarespace_contact_id`,
`created_at`, `last_login_at`, `email_verified`. No password. Rows are created
on demand: when someone joins on the main website's `/join` (`createUserIfNew`,
for an address nobody has), confirms a sign-up, or is granted a role by email
(`findOrCreateUser`).

`display_name` — the "handle" on `/account` — is the only name of a user that
others may be shown, and only the user sets it, on the main website's `/join`
or `/account`. It starts empty, so somewhere that would otherwise print an
email address prints nothing — unless a `people` row is linked to the account.
`displayNameOf` names the account by that person's name while `display_name` is
blank, and every query reading accounts joins it in as `person_name`
(`packages/accounts/src/db/users.ts`), which is not a column.

`first_name` and `last_name` are required on `/join` and never shown publicly.
`/join` fills the public name from them unless the account already has one.

`email_verified` is 1 once the person has followed a magic link mailed to the
address, and is set with `last_login_at` (`markUserLoggedIn`): every sign-in
is one, so the two agree. An account made by a grant, or by `/join` for
someone signed out, is 0 until its owner follows a link.

`bio` is plain text the person writes on `/account`, shown on the main
website's leadership page, and among the advisors on its about page in place of the linked
`people` row's when it is public.

`photo_key` is the account's photo in the people-media bucket, or NULL: an
upload from `/account` (`users/…`), or the leadership photo of the `people`
row linked to the account (`people/…`). See
[architecture.md](architecture.md#account-photos).

`show_on_leadership` is whether the person chose to be on the main website's
leadership page, which shows their photo, handle and bio to everyone whatever
the three visibilities say. It takes all three, and a title, a team to lead or
a chapter to chair, as well (`packages/accounts/src/db/leadership.ts`).

#### Who sees what of a person

`photo_visibility`, `handle_visibility` and `bio_visibility` are each `public`,
`members` or `admins`, chosen on `/account`; a photo starts public, and a
handle and bio for members. `viewerOf`
(`packages/accounts/src/accounts/visibility.ts`)
says which a reader is: an administrator if they are a global admin, or an
admin or chair of the chapter whose people these are, a member if they hold any
role, and otherwise a visitor. The queries listing people take the viewer and leave out what they may
not see, so a page can't show it by mistake: the person is still listed, with a
Lotty Dot for the photo and no name, and a search doesn't find them by it.

`show_on_about` is read by nothing; these replaced it, and
`packages/database/future-migrations/` holds the migration that drops it.

`notify_chapter_changes` and `notify_chapter_roles` are whether an admin is
emailed when a chapter they administer gains a member or a request, and when
someone is given a role in it (`packages/accounts/src/accounts/chapterNotice.ts`);
`notify_team_offers` is whether a global admin is when someone offers to take a
team role (`teamNotice.ts`). Each is opt-out, on `/account`.

`squarespace_contact_id` is the person's contact on the Squarespace site,
the mailing list (`packages/accounts/src/squarespace/contacts.ts`), or NULL
until it is known.

### `teams`, `user_teams`, `team_roles` and `user_team_roles`

The national volunteer teams, which the global admin adds, names and describes
on the main website's `/admin/teams`. `user_teams` is who volunteers for which,
the role every team has and anyone may take, from the website's
`/members/volunteer` a team at a time, or set as a whole by a global admin on
`/admin/people` (`setUserTeams`). An active chapter's chairs are on the
Chapters team too, without a row there: `team_volunteers` (migration 0043) is
the view of everyone on each team, and what every query about who is on one
reads. Ceasing to be a chair takes them off it, and gives up any role they hold
on it, unless they also volunteered or chair another chapter.

`team_roles` are each team's other roles: its lead, which a trigger gives every
team with room for two (migration 0045), and any the global admin adds, each with how many may
hold it (`max_holders`, NULL for no limit). `user_team_roles` is who holds
which: a member's offer from `/members/volunteer` until a global admin assigns
it (`assigned_at`), and only assignments count toward the limit, which the
assigning statement holds (`assignTeamRole`). Global admins are emailed of an
offer. One lead is named "Lead" and each of two "Co-lead" (`shownRoleName`),
except that `/members/volunteer` asks for co-leads whatever the number.

### `member_surveys`

What a member says about themselves, one row per account, each answer NULL when
left blank, kept by `saveMemberSurvey`
(`packages/accounts/src/db/memberSurveys.ts`). `/join`'s second step asks, and
the main website's `/account` changes it. Only a member signed in answers the
first: someone who joins signed out reaches it through the link that confirms
their address, or any sign-in after while their join is unfinished
(`join_progress`).

`state_code` (a state, a territory or `outside_us`), `gender_choice`, `races` (a
JSON array) and `political_choice` each hold values from the lists in
`packages/accounts/src/accounts/demographics.ts`; `gender`, `race_ethnicity` and
`political_orientation` hold the words someone adds to a choice of "other". `confirmed_at` is when they last saved their answers on a
form saying they inform selection. Answers without one were given for another
purpose, or guessed from words by migration 0056, so nothing but the form they
fill in may use them.

### `selections`

Members chosen at random, of one chapter or, with `chapter_id` NULL, of all
national members. `status` goes one way, `draft` → `published` → `frozen` →
`drawn`, and to `cancelled` from any step but the first; a draft is deleted
instead. Each step is a conditional `UPDATE`
(`packages/accounts/src/db/selections.ts`), so it is taken once however many
ask. `features` is the JSON list of what members are grouped by
(`packages/accounts/src/selections/features.ts`), and `shares` the percentage
of seats for each cell, NULL to match the pool. A cell is one value of each
feature, joined by `|`; a missing answer is empty. `residences` is the JSON list
of the states and territories whose residents may be selected, NULL for anywhere.

- `selection_responses`: a member's yes or no to taking part.
- `selection_invites`: who has been sent the invitation, so nobody gets it
  twice. A row is made before the email is sent and deleted if it fails.
- `selection_pool`: who was in the pool when it was frozen and in which cell,
  which nothing changes after, then what became of them: `selected`,
  `alternate` or `removed`. `replaces` names the row whose seat an alternate
  took; it is unique, so a seat is filled once. Deleting an account clears its
  `user_id` and leaves the row, so the published counts still add up.

### `join_progress`

A first sign-up on the main website's `/join` whose questionnaire isn't
answered or skipped yet, one row per account, with the chapter it was for.
`/join` makes it as it first makes the member (`startJoin`) and deletes it on
the welcome's Submit or Skip (`finishJoin`), or when the membership is revoked;
meanwhile a login for a chapter or the website carries on there
([auth.md](auth.md#signing-up)), while the account is a national member. A
member with no row has no join to resume.

### `chapter_photos`

A chapter's gallery, one row per photo, each naming its object in the
chapter-media bucket. `uploaded_by` is who may remove it without
`chapter.gallery.manage`, and is set NULL with their account: the photo stays
the chapter's. `addChapterPhoto` refuses one past 200.

### `user_roles`

`(user_id, chapter_id, role)`, where `chapter_id IS NULL` means a global grant.

SQLite doesn't dedupe NULLs in a plain `UNIQUE` index, so global and
chapter-scoped grants get **two partial unique indexes** rather than one
composite. Roles are `chair` / `admin` / `editor` / `member` / `librarian`; see
[rbac.md](rbac.md) for what each can do. `chair` is a chapter's only, and is
how a chapter's co-chairs are recorded, as many as it names. `librarian` is
global only. A global
`member` is a national member, which every other grant, in a chapter or global
admin, brings with it.

### `membership_revocations`

One row per national membership a global admin revoked, which is also the
block on its address: while a row for its `email_key` has no `lifted_at`, the
address can't sign up, log in, or be granted a role. `email_key` is the
address lowercased with any `+tag` removed and `googlemail.com` read as
`gmail.com` (`emailBlockKey`, `packages/accounts/src/accounts/blocks.ts`),
matched exactly; a partial unique index keeps one unlifted row per key.
`user_id` is `ON DELETE SET NULL`, so deleting the account doesn't lift the
block; lifting sets `lifted_at`/`lifted_by` and keeps the row. See
[rbac.md](rbac.md#national-members).

### `oidc_client_sign_ins`

One row per person per OpenID Connect client they have signed in to — the
wiki, today — written when the token endpoint answers. Back-channel logout
(`packages/accounts/src/oidc/backchannelLogout.ts`) is sent only to someone
here, because the wiki answers a logout for a person it has never seen with an
error. See [auth.md](auth.md#what-the-wiki-is-told).

### `membership_requests`

Join requests for chapters with `requires_approval`: `pending`, `approved` or
`denied`. A partial unique index allows only one pending request per user per
chapter, while keeping the decided ones.

### `events`

Wall-clock `start_date` + `start_time` in the chapter's timezone, plus
`duration_minutes`. Recurrence is described, never materialised — occurrences
are expanded at read time by `src/lib/events/occurrences.ts`:

- `recurrence_type`: `none` | `monthly` | `quarterly`
- `recurrence_anchor`: `date` (the start date's day of the month, held to
  1–28), `weekday` (the Nth or last weekday, per `recurrence_weekday` 0–6 and
  `recurrence_ordinal` 1–4 or −1), or `month_end`
- `recurrence_end_date`: optional stop
- `location_type`: `custom` (uses `location_text`) or `meeting_location` (the
  chapter's meeting location, pointing at its public page)
- `status`: `active` | `canceled` — cancellation is soft

### Credential tables

All six store `sha256(raw token)` as the primary key; the raw value only ever
exists in a cookie, an email, or a URL.

| Table                      | Purpose                                                                                                                        |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `sessions`                 | Host-scoped login sessions. `host` is compared on every load                                                                   |
| `magic_link_tokens`        | Sign-in links: `purpose` (always `login`), the `return_*` destination, `accepts_marketing`, `consumed_at`; `chapter_id` unused |
| `sso_handoff_tokens`       | 60s cross-subdomain handoffs to a chapter or the website, bound to a browser via `browser_nonce`                               |
| `remembered_browsers`      | Marks a browser as having completed a login as a user; waives a confirmation                                                   |
| `oidc_authorization_codes` | 60s codes the wiki trades for an ID token, bound to its client, redirect URI and PKCE challenge                                |
| `calendar_feed_tokens`     | One person's calendar feed URL for one chapter; re-checked against their roles on every fetch (`last_used_at`)                 |

### `dev_magic_link_debug`

Test-only. Written only when `ENABLE_TEST_HOOKS=true`, which no deployed
environment sets. Holds the raw magic-link token so e2e tests can complete a
login without an email provider; its read route 404s when the flag is unset.

## Conventions

- **Ids are UUIDs** (`crypto.randomUUID()` via `packages/accounts/src/ids.ts`),
  generated in application code rather than by the database.
- **Timestamps are SQLite `datetime('now')` strings** (`YYYY-MM-DD HH:MM:SS`),
  computed SQL-side. Don't bind a JS `toISOString()` value into a timestamp
  comparison: its `T` separator sorts above the space in stored values, so an
  expired token would compare as still valid.
- **Enumerations are `CHECK` constraints**, mirrored as TypeScript unions in
  `types.ts`. Change both.
- **Removal is soft** (`status = 'removed'` / `'canceled'`). Nothing in the
  app deletes a user or chapter row; the foreign keys' `ON DELETE` actions are
  for a deletion by hand.
- **Consumption is a conditional `UPDATE`**, not a read-then-write: tokens are
  consumed with `WHERE id = ? AND consumed_at IS NULL AND expires_at >
datetime('now')` so a double redemption can't slip between the two.

## Migrations

Numbered files in `packages/database/migrations`, shared with every project
that reads the database; [its README](../../../packages/database/README.md)
holds the rules for writing one. Here, `npm run db:migrate:local` applies them
to the local D1, and the integration suite applies them to a fresh D1 per run,
so a migration that doesn't apply cleanly fails CI.

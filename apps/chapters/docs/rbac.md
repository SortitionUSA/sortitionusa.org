# Roles and capabilities

What a signed-in person may do. Who they are, and how they came to be signed
in, is [auth.md](auth.md).

Grants live in `user_roles`. A `NULL` `chapter_id` means a **global** grant;
otherwise the grant is scoped to that chapter.

Capabilities are narrow: one names one action, not one job. A request that does
several separable things is checked for all of them, which is why the check
helpers take a single capability or a list — a list means _and_, never _or_.

Four chapter roles, mapped to capabilities in
`packages/accounts/src/rbac/capabilities.ts`. Each row is composed from named
groups — one area of a chapter's business each — so a capability added to an
area reaches every role that holds it.

| Role     | Chapter-scoped capabilities                                                                                                                                                                                                                                                                                                                                                   |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `chair`  | everything `admin` holds: a chair is an admin the chapter names as one of its co-chairs                                                                                                                                                                                                                                                                                       |
| `admin`  | everything below, plus `chapter.roles.grant`, `chapter.roles.revoke`, `chapter.cochairs.assign`, `chapter.membership.requests.view`, `chapter.membership.requests.decide`, `chapter.emails.view`, `chapter.names.view`, `chapter.name.edit`, `chapter.selections.draft`, `chapter.selections.conduct`, `chapter.selections.results.view`                                      |
| `editor` | `chapter.design.view`, `chapter.logo.edit`, `chapter.content.edit`, `chapter.links.edit`, `chapter.resources.edit`, `chapter.gallery.manage`, `chapter.theme.edit`, `chapter.membership.settings.edit`, `chapter.timezone.edit`, `chapter.events.view`, `chapter.events.create`, `chapter.events.cancel`, `chapter.events.calendar.edit`, `chapter.wiki.edit`, and `member`'s |
| `member` | `chapter.roster.view`, `chapter.roles.view`, `chapter.selections.view`, `chapter.calendar.subscribe`, `chapter.gallery.upload`                                                                                                                                                                                                                                                |

Global `admin` holds the global capabilities — `global.chapters.create`,
`global.chapters.remove`, `global.chapters.reactivate`,
`global.chapters.publish`, `global.chapters.import`, `global.admins.grant`, `global.admins.revoke`,
`global.chapters.roles.grant`, `global.chapters.roles.revoke`,
`global.members.view`, `global.members.emails.view`, `global.members.names.view`, `global.members.revoke`,
`global.members.unblock`, `global.members.import`, `global.teams.edit`, `global.teams.roles.assign`, `global.selections.view`,
`global.selections.draft`, `global.selections.conduct`, `global.selections.results.view`, `global.wiki.edit`,
`global.wiki.administer`, `global.library.review`, `global.librarians.assign` — **and every chapter capability**, written out in
`GLOBAL_ROLE_CAPABILITIES` rather than granted by exception. A global grant is
scoped to no chapter, which is what makes it global: `can` answers a
chapter-scoped question from it whatever chapter is asked about. Granting
global admin is named apart from granting a role in one chapter because it
hands over every chapter at once.

Global `librarian` holds `global.library.review` alone: approving and
declining what members suggest for the main website's library, on its
`/admin/library`, and editing any item there or taking a listed one down. A
global admin names librarians on `/admin/roles`. It is held only globally, so
it answers no chapter question, and like every other grant it brings national
membership with it.

Nobody is exempt from the table, this account included: the table is the only
thing that decides, so a capability that should not follow from global admin
can be left out of its row — which an exception inside `can` gives no way to
say. The chapter half of the row is derived from the same groups the chapter
roles use, so a new capability reaches a global admin on its own, and
forgetting one cannot lock the account that administers every chapter out of
all of them.

Three rules keep the list honest:

- **Every capability is checked somewhere.** One nothing asks about reads as a
  guarantee and enforces nothing, while whatever does gate that operation is
  the real permission under a name that claims less.
- **Every capability is granted to some role**, and the compiler enforces it
  (`NoUngrantedCapability`). An orphan is not a locked door but a broken one: a
  page gated on it 403s every role there is, the global admin included.
- **Splitting a capability does not move an authorization**: every role
  holding the name being split holds all the names replacing it.

## What no chapter role holds

`chapter.level.edit` and `chapter.location.edit` are chapter-scoped and asked
about a particular chapter, but held only by global admin. A chapter's
location is its place on a map every chapter shares, where a state has one
state chapter; its level is Sortition USA's assessment of it, so a chapter
promoting itself to Leading would defeat the concept's purpose.

What makes that a guarantee rather than a note on a form is that `/settings`
asks the same check the action does. A reader holding it gets a `<select>`; a
reader without it gets the level as a badge and no control — not a disabled
one, which would still read as theirs. The level is then absent from what that
reader submits, and `designChanges` skips an absent field rather than reading
it as a change; otherwise every chapter admin saving a description would be
403'd by a control they were never shown. Granting either capability to the
chapter `admin` role later is one line in `capabilities.ts`, and the form
follows, because what it renders is decided by the check.

## Reading a chapter's people

Reads are separated from writes, and from each other where they disclose
different things. Four readings of who belongs to a chapter, least disclosing
first: `chapter.roster.view` (everyone here, each as much as they show the
reader; every member's), `chapter.roles.view` (what they may do; every
member's too),
`chapter.emails.view` (the
address they never chose to publish — separate from administering people for
that reason; that one role holds both is a fact about the role) and
`chapter.names.view` (the first and last name they gave, which the public never
sees: their public name is `display_name`). Who sees a photo, handle or bio
someone keeps to administrators is decided by the reader's role, not by any of
these ([data-model.md](data-model.md#who-sees-what-of-a-person)).

A chapter's `/members` is gated on `chapter.roster.view` and lists everyone
holding a role there, chairs first, then by role, newest first. It shows
and searches addresses only with `chapter.emails.view`, and first and last
names only with `chapter.names.view`; without them, a reader sees the
account's public name or a placeholder, and the list's query doesn't return
what they may not see. How a row shows the names is `listedPerson`, in
`packages/accounts/src/accounts/profile.ts`. Its requests to join are `chapter.membership.requests.view`,
checked in the page rather than folded into the gate, so a reader given one and
not the other sees the half they may see instead of a 403. Its Role column is
`chapter.roles.view`'s. Removing someone is `chapter.roles.revoke`, and
removing a chair takes `chapter.cochairs.assign` too, as making or unmaking
one in the list does. The form adding
someone by email accepts an address the admin already knows rather than
disclosing one, so there is nothing to gate.

## Selections

A selection of members at random ([data-model.md](data-model.md#selections))
belongs to a chapter or, with no chapter, to Sortition USA, and the same four
capabilities exist for each, `chapter.selections.*` and `global.selections.*`:

- `view`, every member's: one that is published, and how many are in each of
  its groups once its pool is frozen.
- `draft`: one that isn't published yet, which nobody else learns exists.
- `conduct`: publishing it, inviting, freezing, drawing, removing and
  cancelling, none of which can be taken back.
- `results.view`: who was drawn. Everyone else knows only whether they were.
  Addresses and first and last names in it need the capabilities that show
  them on the Members page too.

An admin is shown how many share each group, never whose answers they are, and
never a group's number when it is under five. That isn't a guarantee: the group
of someone they remove is published, and a draft's eligible total can be
compared as its rules change.

## Changing a chapter's people

A request that does two things only sometimes is checked for the second only
when it does it:

- `roles.decideMembership` — settling a request needs
  `chapter.membership.requests.decide`. Approving also grants the applicant
  `member`, so that branch additionally requires `chapter.roles.grant`; denying
  does not.
- `roles.setPositions` — the Members page's roles, saved together. Someone is
  one thing in a chapter: a member, an editor, an admin or a chair, each a role
  in `user_roles`. Each change gives one role and
  takes another, so it needs `chapter.roles.grant` and `chapter.roles.revoke`,
  and `chapter.cochairs.assign` when either side is a chair. Only rows whose
  role changed are written, each in one batch (`setPositionStatements`), and an
  admin who isn't a global one can't stop being an admin themselves.
- `roles.removeMember` (`chapter.roles.revoke`) takes every role they hold in
  the chapter, a chair's included; their national membership
  stays, and an admin can't remove themselves. Removing the chapter's last
  admin is allowed, with the dialog saying so.

A chapter's admins, and every global admin, are emailed when its people change
(`packages/accounts/src/accounts/chapterNotice.ts`), after the response:
someone joins it (on `/join`, by an approved request, or by a grant), asks to
join it, or is given a role beyond membership. Whoever made the change isn't
emailed, and neither is an admin who turned these off on `/account`
(`users.notify_chapter_changes` for joining or asking to,
`notify_chapter_roles` for a role, both on by default; someone added with a role
is news of both). Whoever it is about hears of it
only when an admin added them or approved their request, by an email of their own. What a grant
did is read in the same batch that writes it (`grantBatch`), so two grants at
once can't both count as someone's arrival. Without `RESEND_API_KEY` (locally)
nothing is sent.

## Change-scoped checks

`chapter.saveBasics` and `/settings`' other sections post every field they
have on every save, so requiring the union would make the widest capability the
price of touching any. Instead each field names its own capability and is
checked only when the submission changes it.

`packages/accounts/src/rbac/changes.ts` builds a `ChangeSet`: each entry is a
field of the update, the capability changing it needs, and the two values to
compare. Equal values are not a change — nothing is required, and nothing is
written. `src/lib/chapters/designChanges.ts` is `/settings`' mapping, and the
whole of what its forms may touch: a field missing from it cannot be saved, and
a field with the wrong capability there is guarded by the wrong permission.

What makes it sound is that one record answers both questions. A field the
diff calls unchanged is not written either, so a comparison that errs in the
permissive direction skips the write it skipped the check for, rather than
writing something nobody was authorized for. So never write a field that isn't
in the set, and never widen a comparison without asking what it would then let
through. Anything with an effect rather than a value — replacing the logo,
whose key exists only once the upload succeeds — is declared as an `effect`,
and performed after the check.

The check is not something a handler remembers to call.
`defineChapterUpdateAction` takes the change set as a required argument, checks
every capability it names before the handler body runs, and hands the
authorized update to the handler. Reading the set open inside an action is an
ESLint error, so the values to write can only come from the far side of the
check.

Its `requirement` argument is the floor: what it takes to reach the form at
all — `chapter.design.view` for `/settings`. A save that changes nothing needs
nothing beyond the floor, which is an answer computed from a diff and never an
empty capability list handed to a check (`can` and the `require*` helpers only
accept non-empty requirements for exactly that reason: `[].every(...)` is
true).

## National members

A **national member** is a global `member` grant: someone who belongs to
Sortition USA, through a chapter or not. Everyone who holds a role is one —
`grantStatements`, the SQL that grants a role, adds the national grant in
the same batch as any chapter role or global admin. The one other is the
contact import's, below, which grants only national membership, under the
same block. Revoking a role leaves it:
leaving a chapter, or the global admins, isn't leaving Sortition USA. It holds
`global.wiki.edit` and `global.selections.view` and nothing else — no chapter capability, since a global
grant answers chapter questions for every chapter; a national member is in no
chapter until they join one.

Global admins see national members at the main website's `/admin/people`,
newest first, filterable by role, chapter and team, and searchable by name —
and by address only for a reader holding `global.members.emails.view`, since
matching on an address they can't see would disclose it; first and last names
likewise only with `global.members.names.view`. The page is gated on
`global.members.view`, and the address, the first and last names, and the
revoke and unblock controls on their own capabilities.

Importing (`global.members.import`, on the same page) makes every contact in
Squarespace's export a national member: an account for each address without
one, with the contact's names but no public name (unnamed to other members
until they set one on `/account`, or become a chair), and the national grant dated by the contact's earliest date. It
is previewed before it writes, sends no email, skips a revoked address, and
only ever adds (`packages/accounts/src/accounts/contactImport.ts`): an account
the address already has gains only a first or last name it lacks, and never a
public name, which its owner may have cleared. Its accounts are keyed by
address, as the chapter import's chairs are, so the two run in either order:
a chair the chapter import made gets their contact's names and date, and a
contact imported first is made chair by the chapter import.

Revoking (`global.members.revoke`, `packages/accounts/src/accounts/revoke.ts`)
is also a block, recorded in `membership_revocations`: while it stands, its
address can't sign up, log in, or be granted a role. The block matches the
address with any `+tag` removed and `googlemail.com` read as `gmail.com`
(`emailBlockKey`), so `name+a@gmail.com` and `name@googlemail.com` — one inbox
— are blocked together, and every account already sharing that key is revoked
with it. For each, in one batch: the national grant, any librarian grant, and every chapter grant,
any pending request (an approval would grant a chapter role, and with it the
membership), any join left unfinished (`join_progress`), and every session.
Each account's wiki sessions end too, by back-channel logout.

The block is enforced at each way in: `requestMagicLink` and `/join` mail a
blocked address nothing, answering as for an unknown one so the form discloses
no block; `verifyMagicLink` refuses a link mailed before the block; and
`grantRole` throws `BlockedEmailError`, which the action wrappers answer with
its message. A revocation is refused when any account it would block is a
global admin, who would otherwise be locked out still holding every chapter;
that grant is the global roles page's to take first. The page asks before it
revokes, naming every account the block covers, each chapter role lost and any
chapter left without an admin. Unblocking (`global.members.unblock`) marks the
record lifted rather than deleting it, and restores nothing.

## Checking

In `packages/accounts/src/rbac/authorize.ts` and `src/actions/_shared.ts`:

- `requireCapability(locals, requirement)` — in page frontmatter. Returns a
  `Response` to return immediately, or `null` to proceed. It defaults the
  chapter to `locals.tenant`, because threading the id by hand and forgetting
  would silently drop every chapter-scoped grant and 403 the chapter's own
  admins.
- `requireChapterCapability(context, requirement)` — in actions. Throws an
  `ActionError`, and returns the chapter row so the handler can't operate
  cross-tenant. `defineChapterUpdateAction` calls it for the floor and again
  for each capability the submission's changes earned.
- `hasChapterAccess(roles, chapterId)` — a different question: "is this person
  in this chapter at all", for members-only links and stored media (see
  [architecture.md](architecture.md#media)), not "may they do this".
- `hasChapterAdmin(roles, chapterId)` — whether a reader has a `/settings` page
  on a chapter: any one of `CHAPTER_ADMIN_CAPABILITIES`. The page and its link
  in the chapter's header both ask it, so the header can't offer a page that
  refuses.

The first global admin cannot be created through the UI (there'd be nobody to
grant it), so the bootstrap workflow seeds one or more. See
[environments.md](environments.md).

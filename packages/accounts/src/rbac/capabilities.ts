import type { Role } from "../db/types";

/**
 * One capability names one action.
 *
 * The list is deliberately finer-grained than the roles that hold it: a
 * capability describes a thing the software can be asked to do, not a job
 * someone has. Where a single request does several such things — the Design
 * form saves prose, a photo, co-chairs, a theme and three settings in one
 * POST — the caller is checked for all of them, which is why the
 * `require*Capability` helpers and the action wrappers take a list.
 *
 * Two rules keep this list honest:
 *
 * 1. Every capability here is checked somewhere. A capability nothing asks
 *    about is a permission that doesn't exist: it reads as a guarantee and
 *    enforces nothing, while whatever does gate that operation is the real
 *    permission, under a name that claims less.
 * 2. Splitting a capability into narrower ones does not move an
 *    authorization. Every role that holds the name being split holds all of
 *    the names replacing it, and who may do what is unchanged the day of the
 *    split; the point of it is what can be said afterwards.
 */
export type Capability =
  // -- Accounts host: the chapter registry -----------------------------------
  // Renaming is its own name because it is neither opening a chapter nor
  // closing one: the row survives, and what changes is what the organization
  // calls it, in the list it keeps. A chapter naming itself on its own admin
  // page is `chapter.name.edit`, below.
  | "global.chapters.create"
  | "global.chapters.remove"
  | "global.chapters.reactivate"
  // Making a new chapter's site public, once its chair has filled it in.
  | "global.chapters.publish"
  // Filling the registry from a spreadsheet. The import is its own name, and
  // what it writes asks for the capabilities of each part as well: opening
  // chapters, their level, place and links, and making their chairs.
  | "global.chapters.import"
  // -- Accounts host: handing out authority -----------------------------------
  // Granting global admin is the most consequential write in the system — it
  // hands over every chapter at once — so it is named apart from granting a
  // role inside one chapter, and granting is named apart from revoking.
  | "global.admins.grant"
  | "global.admins.revoke"
  | "global.chapters.roles.grant"
  | "global.chapters.roles.revoke"
  // -- Accounts host: national members ----------------------------------------
  // The list of everyone who belongs to Sortition USA. Reading it, reading the
  // addresses on it, ending someone's membership (which blocks their address)
  // and lifting that block are each named apart for the reason the
  // chapter roster's are: an address is the one piece of identity a member
  // never chose to publish, and taking someone out is not letting them back.
  // The first and last name they gave are the same kind of thing, named apart
  // from the address because a reader can be fit for one and not the other.
  // Importing makes members in bulk, from the mailing list's export: an
  // account and a membership for every address on it, which no other write
  // does for more than one person at a time.
  | "global.members.view"
  | "global.members.emails.view"
  | "global.members.names.view"
  | "global.members.revoke"
  | "global.members.unblock"
  | "global.members.import"
  // -- National volunteer teams ----------------------------------------------
  // Which teams there are, what each is called and is for, and the roles each
  // has, is one capability; who holds those roles is another, as a chapter's
  // pages and its people are.
  | "global.teams.edit"
  | "global.teams.roles.assign"
  // -- Titles ----------------------------------------------------------------
  // Who holds each of the organization's offices. A title grants nothing; it
  // names its holder on the leadership page, if they choose to be there.
  | "global.titles.assign"
  // -- Selections, of national members (../db/selections.ts) ------------------
  // Seeing one once it is published, as every member may; writing one while it
  // is a draft; taking it through its steps, which can't be taken back; and
  // reading who was drawn, whom everyone else knows only as a number. A
  // chapter's own selections have the same four, below.
  | "global.selections.view"
  | "global.selections.draft"
  | "global.selections.conduct"
  | "global.selections.results.view"
  // -- The library -------------------------------------------------------------
  // The main website's /library, which members suggest items for. Reviewing
  // is approving a suggestion, declining it, and taking an item down; who may
  // review is the librarians, whom a global admin names.
  | "global.library.review"
  | "global.librarians.assign"
  // -- The wiki (apps/wiki) ---------------------------------------------------
  // Asked when the wiki logs someone in through chapters (../oidc), and
  // carried to it as the groups that person gets there. Editing the wiki's
  // general pages and administering the wiki are named apart, because
  // administering it is blocking people and deleting pages, not writing them.
  | "global.wiki.edit"
  | "global.wiki.administer"
  // -- A chapter's people ---------------------------------------------------
  // Separate readings of the same roster, from least to most disclosing: who
  // is here, what they may do, and the address and the first and last name
  // they never chose to publish. Every member holds the first two: the first
  // opens the members' page, the second shows each person's role on it. An
  // editor lacks the last two. None of them decides who
  // sees a photo, handle or bio kept to administrators: the reader's role does
  // (../accounts/visibility.ts).
  | "chapter.roster.view"
  | "chapter.roles.view"
  | "chapter.emails.view"
  | "chapter.names.view"
  | "chapter.roles.grant"
  | "chapter.roles.revoke"
  | "chapter.membership.requests.view"
  | "chapter.membership.requests.decide"
  | "chapter.cochairs.assign"
  // -- A chapter's selections -----------------------------------------------
  | "chapter.selections.view"
  | "chapter.selections.draft"
  | "chapter.selections.conduct"
  | "chapter.selections.results.view"
  // -- A chapter's events ---------------------------------------------------
  | "chapter.events.view"
  | "chapter.events.create"
  | "chapter.events.cancel"
  | "chapter.events.calendar.edit"
  // -- A chapter's pages ----------------------------------------------------
  | "chapter.design.view"
  | "chapter.name.edit"
  | "chapter.logo.edit"
  | "chapter.content.edit"
  | "chapter.resources.edit"
  // Adding a photo to the members' gallery, and removing anyone's from it.
  // Whoever added one may remove it without the second.
  | "chapter.gallery.upload"
  | "chapter.gallery.manage"
  | "chapter.theme.edit"
  // Its own name rather than part of `chapter.content.edit`, because a link
  // can be members-only: the same edit that adds one decides whether a
  // private group's invite is published to every visitor.
  | "chapter.links.edit"
  // -- A chapter's settings -------------------------------------------------
  | "chapter.membership.settings.edit"
  | "chapter.timezone.edit"
  // A chapter's level is the organization's judgement of it, and its location
  // is its place on the organization's map, so both are named apart from the
  // settings a chapter makes about itself. No chapter role holds either — see
  // ORGANIZATION_SETTINGS below.
  | "chapter.level.edit"
  | "chapter.location.edit"
  // -- A chapter's section of the wiki ----------------------------------------
  // Editing the pages the wiki keeps for this chapter. Asked, like the two
  // `global.wiki.` capabilities, when the wiki logs someone in; the wiki is
  // told which chapters it holds for.
  | "chapter.wiki.edit"
  // -- Subscribing to a chapter's calendar -----------------------------------
  // Minting yourself a personal, subscribable feed URL for a chapter. Its own
  // capability rather than a corollary of `chapter.events.view`, because the
  // two answer different questions: reading the calendar on the site is a
  // session doing it, while a feed URL is a bearer credential that keeps
  // working from Google's servers with no session at all. Every chapter role
  // holds it, `member` included — belonging to the chapter is the whole of
  // what it takes to put its meetings in your own calendar.
  | "chapter.calendar.subscribe";

/**
 * What a caller must hold: one capability, or several that are all required.
 *
 * The tuple type is non-empty on purpose. An empty array would be vacuously
 * satisfied — `[].every(...)` is true — so a mistyped or programmatically
 * built requirement would authorize everyone rather than no one.
 */
export type CapabilityRequirement = Capability | readonly [Capability, ...Capability[]];

// Roles are composed from the named groups below rather than from the flat
// list. Each group is one area of a chapter's business, so a role's row says
// which areas it covers and stays readable as the list grows — and a
// capability added to an area reaches every role that holds it.

/** Deciding who belongs to a chapter, and what they may do once they do. */
const PEOPLE_ADMINISTRATION = [
  "chapter.roles.grant",
  "chapter.roles.revoke",
  "chapter.membership.requests.view",
  "chapter.membership.requests.decide",
  "chapter.cochairs.assign",
] as const satisfies readonly Capability[];

/**
 * A chapter's calendar.
 *
 * `chapter.events.calendar.edit` sits in this group rather than with the
 * admin page's settings because it's the same audience as the rest of a
 * chapter's calendar. See apps/chapters' src/lib/events/googleCalendar.ts.
 */
const EVENT_MANAGEMENT = [
  "chapter.events.view",
  "chapter.events.create",
  "chapter.events.cancel",
  "chapter.events.calendar.edit",
] as const satisfies readonly Capability[];

/** The chapter's pages and the forms that edit them. */
const PUBLIC_PAGE_EDITING = [
  "chapter.design.view",
  "chapter.logo.edit",
  "chapter.content.edit",
  "chapter.resources.edit",
  "chapter.gallery.manage",
  "chapter.theme.edit",
  "chapter.links.edit",
] as const satisfies readonly Capability[];

/**
 * How the chapter behaves rather than how it reads: who may join it, and
 * what clock its events keep.
 */
const CHAPTER_SETTINGS = [
  "chapter.membership.settings.edit",
  "chapter.timezone.edit",
] as const satisfies readonly Capability[];

/**
 * Reading another member's email address, which is its own permission and not
 * a corollary of administering people: an address is the one piece of
 * identity a member never chose to publish. One role holds both, which is a
 * fact about that role rather than about the two capabilities.
 */
const ADDRESS_DISCLOSURE = ["chapter.emails.view"] as const satisfies readonly Capability[];

/**
 * Reading the first and last name a member gave (users.first_name and
 * last_name), which the public never sees: their public name is
 * display_name. Apart from ADDRESS_DISCLOSURE for the same reason it stands
 * apart from administering people.
 */
const GIVEN_NAME_DISCLOSURE = ["chapter.names.view"] as const satisfies readonly Capability[];

/** What the chapter is called, everywhere it is named: its admins', not its editors'. */
const CHAPTER_NAMING = ["chapter.name.edit"] as const satisfies readonly Capability[];

/**
 * What Sortition USA decides about a chapter: its level, and where it is.
 *
 * The only chapter-scoped capabilities that no chapter role holds. A level is
 * an assessment of a chapter, so one promoting itself to Leading would be the
 * concept defeating its own purpose; a location is a place on a map every
 * chapter shares, where a state has one state chapter. They are spread into
 * the global admin's row and nowhere else, which is what makes the admin page
 * show both as plain text to everyone who administers only their own chapter.
 *
 * They are still `chapter.`-prefixed and still asked about a particular
 * chapter, because that is what they are authority over. Only the grant that
 * carries them happens to be scoped to no chapter, which is how a global
 * grant answers a chapter-scoped question everywhere (see `can`).
 *
 * Giving either to `admin` later is one line here, and the admin page follows
 * without an edit, because what it renders is decided by the check and not by
 * who the reader is.
 */
const ORGANIZATION_SETTINGS = [
  "chapter.level.edit",
  "chapter.location.edit",
] as const satisfies readonly Capability[];

/**
 * What belonging to a chapter lets you do: see who else does, what each of
 * them does there and the selections made of them, put its meetings in your
 * own calendar, and add to its gallery.
 *
 * Its own group because every chapter role holds it, including `member`, so
 * it can't live in a group built for the people who administer something. It
 * is asked with `can(..., { chapterId })`: a role in a different chapter says
 * nothing about this one.
 */
const BELONGING = [
  "chapter.roster.view",
  "chapter.roles.view",
  "chapter.selections.view",
  "chapter.calendar.subscribe",
  "chapter.gallery.upload",
] as const satisfies readonly Capability[];

/** Choosing some of the chapter's people at random, and knowing who. */
const SELECTION_ADMINISTRATION = [
  "chapter.selections.draft",
  "chapter.selections.conduct",
  "chapter.selections.results.view",
] as const satisfies readonly Capability[];

/** The chapter's own section of the wiki. */
const WIKI_SECTION_EDITING = ["chapter.wiki.edit"] as const satisfies readonly Capability[];

/**
 * Everything a chapter can be asked to do about itself.
 *
 * ORGANIZATION_SETTINGS is deliberately not in here. This list is what the chapter
 * `admin` role gets and what a global admin gets on top of the registry
 * capabilities, so anything added to it reaches both — which is right for
 * every capability a chapter exercises over itself, and wrong for the two it
 * doesn't.
 */
const ALL_CHAPTER_CAPABILITIES = [
  ...PEOPLE_ADMINISTRATION,
  ...ADDRESS_DISCLOSURE,
  ...GIVEN_NAME_DISCLOSURE,
  ...EVENT_MANAGEMENT,
  ...PUBLIC_PAGE_EDITING,
  ...CHAPTER_NAMING,
  ...CHAPTER_SETTINGS,
  ...SELECTION_ADMINISTRATION,
  ...WIKI_SECTION_EDITING,
] as const satisfies readonly Capability[];

// The two tables are declared with `satisfies` rather than an annotation so
// they keep the capability names in their types, which is what lets
// NoUngrantedCapability below read back what has actually been granted. The
// exports are widened again, because a list of specific literals won't accept
// `.includes(capability)` for an arbitrary Capability.
const CHAPTER_ADMINISTRATION = [...ALL_CHAPTER_CAPABILITIES, ...BELONGING] as const;

const CHAPTER_ROLES = {
  // A chair is an admin the chapter names as one; the name is all it adds.
  chair: CHAPTER_ADMINISTRATION,
  admin: CHAPTER_ADMINISTRATION,
  editor: [
    ...PUBLIC_PAGE_EDITING,
    ...CHAPTER_SETTINGS,
    ...EVENT_MANAGEMENT,
    ...WIKI_SECTION_EDITING,
    ...BELONGING,
  ],
  // `member` administers nothing in its own chapter. Belonging is what it
  // records (hasChapterAccess).
  member: [...BELONGING],
  // Held only globally (migration 0050's CHECK), so it answers no chapter question.
  librarian: [],
} satisfies Record<Role, readonly Capability[]>;

export const CHAPTER_ROLE_CAPABILITIES: Record<Role, readonly Capability[]> = CHAPTER_ROLES;

/** The chapter list itself: opening a chapter, publishing its site, closing it, reopening it. */
const CHAPTER_REGISTRY = [
  "global.chapters.create",
  "global.chapters.remove",
  "global.chapters.reactivate",
  "global.chapters.publish",
  "global.chapters.import",
] as const satisfies readonly Capability[];

/** Handing out authority, which only the accounts host does. */
const AUTHORITY_GRANTING = [
  "global.admins.grant",
  "global.admins.revoke",
  "global.chapters.roles.grant",
  "global.chapters.roles.revoke",
] as const satisfies readonly Capability[];

/**
 * The national member list, ending a membership on it, lifting the block
 * that leaves, and importing members from the mailing list. Revoking takes someone out of every chapter too, since every
 * chapter member is a national member — so it is a global capability, held
 * where every chapter's roles are.
 */
const MEMBER_ADMINISTRATION = [
  "global.members.view",
  "global.members.revoke",
  "global.members.unblock",
  "global.members.import",
] as const satisfies readonly Capability[];

/** The volunteer teams, their roles, and who holds them. */
const TEAM_ADMINISTRATION = [
  "global.teams.edit",
  "global.teams.roles.assign",
] as const satisfies readonly Capability[];

/** The organization's offices, and who holds them. */
const TITLE_ADMINISTRATION = ["global.titles.assign"] as const satisfies readonly Capability[];

/** SELECTION_ADMINISTRATION, of national members. */
const NATIONAL_SELECTION_ADMINISTRATION = [
  "global.selections.draft",
  "global.selections.conduct",
  "global.selections.results.view",
] as const satisfies readonly Capability[];

/** What belonging to Sortition USA lets you see of the selections made of its members. */
const NATIONAL_SELECTION_VIEWING = ["global.selections.view"] as const satisfies readonly Capability[];

/** The library's suggestions and items. */
const LIBRARY_REVIEW = ["global.library.review"] as const satisfies readonly Capability[];

/** Who the librarians are. */
const LIBRARIAN_ADMINISTRATION = ["global.librarians.assign"] as const satisfies readonly Capability[];

/** Reading national members' addresses; see ADDRESS_DISCLOSURE for why it stands apart. */
const MEMBER_ADDRESS_DISCLOSURE = ["global.members.emails.view"] as const satisfies readonly Capability[];

/** Reading national members' first and last names; see GIVEN_NAME_DISCLOSURE. */
const MEMBER_NAME_DISCLOSURE = ["global.members.names.view"] as const satisfies readonly Capability[];

/**
 * The wiki's general pages, which every national member writes. A section
 * only some of them may write — admins and editors, say — would be a
 * capability of its own beside this one, not a narrowing of it.
 */
const WIKI_EDITING = ["global.wiki.edit"] as const satisfies readonly Capability[];

/** Running the wiki: blocking people and deleting pages, not writing them. */
const WIKI_ADMINISTRATION = ["global.wiki.administer"] as const satisfies readonly Capability[];

/**
 * A global grant is scoped to no chapter, which is what makes it global: `can`
 * answers a chapter-scoped question from it whatever chapter is being asked
 * about. So a global admin administering every chapter is spelled out here —
 * every chapter capability, plus the two things only the accounts host does.
 *
 * Spelling it out, rather than answering for this account before the table is
 * consulted, is what keeps the list the only thing that decides — for the
 * most privileged account as much as for a chapter's newest member. A
 * capability that should *not* follow from global admin can then be left out
 * of this row, which an exception in `can` gives no way to say.
 *
 * The chapter half is derived rather than listed so that a capability added
 * to a group reaches a global admin on its own: withholding one should be a
 * deliberate edit here, and forgetting one should not be able to lock the
 * account that administers every chapter out of all of them.
 */
const GLOBAL_ROLES = {
  admin: [
    ...CHAPTER_REGISTRY,
    ...AUTHORITY_GRANTING,
    ...MEMBER_ADMINISTRATION,
    ...MEMBER_ADDRESS_DISCLOSURE,
    ...MEMBER_NAME_DISCLOSURE,
    ...TEAM_ADMINISTRATION,
    ...TITLE_ADMINISTRATION,
    ...NATIONAL_SELECTION_ADMINISTRATION,
    ...NATIONAL_SELECTION_VIEWING,
    ...LIBRARY_REVIEW,
    ...LIBRARIAN_ADMINISTRATION,
    ...WIKI_EDITING,
    ...WIKI_ADMINISTRATION,
    ...ALL_CHAPTER_CAPABILITIES,
    ...ORGANIZATION_SETTINGS,
    ...BELONGING,
  ],
  // A national member: someone who belongs to Sortition USA, through a
  // chapter or not. Every chapter grant carries one (grantRole), so every
  // chapter member holds this row too. It answers no chapter question — a
  // national member is in no chapter until they join one.
  member: [...WIKI_EDITING, ...NATIONAL_SELECTION_VIEWING],
  // Every librarian is a national member too (grantRole), so holds that row as well.
  librarian: [...LIBRARY_REVIEW],
} satisfies Partial<Record<Role, readonly Capability[]>>;

export const GLOBAL_ROLE_CAPABILITIES: Partial<Record<Role, readonly Capability[]>> = GLOBAL_ROLES;

/**
 * Every capability is granted to some role — checked by the compiler, because
 * it is a fact about these tables rather than about any behaviour, and the
 * place to catch it is where they are written.
 *
 * An orphan is not a locked door but a broken one: a capability nothing
 * grants can only ever be refused, so a page or action gated on one 403s
 * every role there is. The names are read back out of the tables themselves
 * and not out of the groups that build them: a group no role spreads grants
 * nothing, and reading the groups would call its capabilities granted.
 * `Exclude` names the offender in the error.
 */
type GrantedCapability =
  (typeof CHAPTER_ROLES)[Role][number] | (typeof GLOBAL_ROLES)[keyof typeof GLOBAL_ROLES][number];

type AssertNever<T extends never> = T;
export type NoUngrantedCapability = AssertNever<Exclude<Capability, GrantedCapability>>;

/** What opens some of the website's admin: any one of these (apps/website's lib/adminSections.ts). */
export const GLOBAL_ADMIN_CAPABILITIES = [
  "global.members.view",
  "global.teams.edit",
  "global.teams.roles.assign",
  "global.library.review",
] as const satisfies readonly Capability[];

/**
 * What opens a chapter's admin page: any one of these.
 */
export const CHAPTER_ADMIN_CAPABILITIES = [
  "chapter.design.view",
  "chapter.events.view",
] as const satisfies readonly Capability[];

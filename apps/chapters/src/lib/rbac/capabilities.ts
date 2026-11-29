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
  // -- Global host: the chapter registry -----------------------------------
  // Renaming is its own name because it is neither opening a chapter nor
  // closing one: the row survives, and what changes is what the organization
  // calls it. It sits here rather than among a chapter's own settings for the
  // same reason `chapter.level.edit` does — the registry is the list Sortition
  // USA keeps, and a chapter renaming itself in it is the list ceasing to be
  // the organization's. Giving chapters a say later is a `chapter.`-prefixed
  // capability of its own, not a widening of this one.
  | "global.chapters.create"
  | "global.chapters.rename"
  | "global.chapters.remove"
  | "global.chapters.reactivate"
  // Filling the registry from a spreadsheet: it opens chapters and sets what
  // only the organization sets about them (state, level), in one request.
  | "global.chapters.import"
  // -- Global host: handing out authority -----------------------------------
  // Granting global admin is the most consequential write in the system — it
  // hands over every chapter at once — so it is named apart from granting a
  // role inside one chapter, and granting is named apart from revoking.
  | "global.admins.grant"
  | "global.admins.revoke"
  | "global.chapters.roles.grant"
  | "global.chapters.roles.revoke"
  // -- A chapter's people ---------------------------------------------------
  // Three separate readings of the same roster, from least to most
  // disclosing: who is here, what they may do, and the address they never
  // chose. `chapter.emails.view` is the one an editor lacks.
  | "chapter.members.view"
  | "chapter.roles.view"
  | "chapter.emails.view"
  | "chapter.roles.grant"
  | "chapter.roles.revoke"
  | "chapter.membership.requests.view"
  | "chapter.membership.requests.decide"
  // -- A chapter's events ---------------------------------------------------
  | "chapter.events.view"
  | "chapter.events.create"
  | "chapter.events.cancel"
  | "chapter.events.calendar.edit"
  // -- A chapter's public page ----------------------------------------------
  | "chapter.design.view"
  | "chapter.content.edit"
  | "chapter.photo.manage"
  | "chapter.cochairs.assign"
  | "chapter.theme.edit"
  // Its own name rather than part of `chapter.content.edit`, because a link
  // can be members-only: the same edit that adds one decides whether a
  // private group's invite is published to every visitor.
  | "chapter.links.edit"
  // -- A chapter's settings -------------------------------------------------
  // Whether the page is public at all is its own capability: it is the only
  // setting on the Design form that decides who may read the chapter, rather
  // than how the chapter reads.
  | "chapter.membership.settings.edit"
  | "chapter.visibility.edit"
  | "chapter.timezone.edit"
  | "chapter.state.edit"
  // Setting a chapter's level is the organization's judgement of that chapter,
  // so it is named apart from the settings a chapter makes about itself. No
  // chapter role holds it — see LEVEL_ASSESSMENT below.
  | "chapter.level.edit"
  // -- The national picture --------------------------------------------------
  // Reading the chapter map: which chapters Sortition USA has and where they
  // are. It is a `global.` capability because the map is a reading of the
  // whole registry, on the global host — but unlike the rest of that prefix it
  // is held by every chapter role, because the audience is anyone with a
  // foothold in any chapter, not the people who administer the registry. That
  // is a fact about the roles below, not about this name.
  | "global.chapters.map.view"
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
  "chapter.roles.view",
  "chapter.roles.grant",
  "chapter.roles.revoke",
  "chapter.membership.requests.view",
  "chapter.membership.requests.decide",
] as const satisfies readonly Capability[];

/**
 * A chapter's calendar.
 *
 * `chapter.events.calendar.edit` sits in this group rather than with the
 * Design form's settings because it's the same audience as the rest of a
 * chapter's calendar — including `coordinator`, which holds no Design
 * capability at all. See src/lib/events/googleCalendar.ts.
 */
const EVENT_MANAGEMENT = [
  "chapter.events.view",
  "chapter.events.create",
  "chapter.events.cancel",
  "chapter.events.calendar.edit",
] as const satisfies readonly Capability[];

/**
 * The chapter's public page and the form that edits it.
 *
 * `chapter.members.view` belongs to this group because the co-chair picker on
 * that form is a list of the chapter's roster: filling the form in means
 * seeing who holds a role here, so whoever edits the page can read the names.
 * Only the names — the addresses are `chapter.emails.view`, which this group
 * does not carry.
 */
const PUBLIC_PAGE_EDITING = [
  "chapter.design.view",
  "chapter.members.view",
  "chapter.content.edit",
  "chapter.photo.manage",
  "chapter.cochairs.assign",
  "chapter.theme.edit",
  "chapter.links.edit",
] as const satisfies readonly Capability[];

/**
 * How the chapter behaves rather than how it reads: who may join it, who may
 * read it at all, what clock its events keep, and where it sits on the map.
 */
const CHAPTER_SETTINGS = [
  "chapter.membership.settings.edit",
  "chapter.visibility.edit",
  "chapter.timezone.edit",
  "chapter.state.edit",
] as const satisfies readonly Capability[];

/**
 * Reading another member's email address, which is its own permission and not
 * a corollary of administering people: an address is the one piece of
 * identity a member never chose to publish. One role holds both, which is a
 * fact about that role rather than about the two capabilities.
 */
const ADDRESS_DISCLOSURE = ["chapter.emails.view"] as const satisfies readonly Capability[];

/**
 * Setting a chapter's level.
 *
 * The only chapter-scoped capability that no chapter role holds. A level is
 * Sortition USA's assessment of a chapter — how far along it is, or that it is
 * an allied organization rather than a chapter at all — so a chapter promoting
 * itself to Leading would be the concept defeating its own purpose. It is
 * spread into the global admin's row and nowhere else, which is what makes the
 * Design form render the control read-only for everyone who administers only
 * their own chapter.
 *
 * It is still `chapter.`-prefixed and still asked about a particular chapter,
 * because that is what it is: authority over one chapter's level. Only the
 * grant that carries it happens to be scoped to no chapter, which is how a
 * global grant answers a chapter-scoped question everywhere (see `can`).
 *
 * Keeping it out of the chapter roles is a deliberate starting point rather
 * than a law: giving it to `admin` later is one line here, and the Design form
 * follows without an edit, because what it renders is decided by the check and
 * not by who the reader is.
 */
const LEVEL_ASSESSMENT = ["chapter.level.edit"] as const satisfies readonly Capability[];

/**
 * Seeing the chapter map.
 *
 * Its own group, and not part of ALL_CHAPTER_CAPABILITIES, because it is the
 * one thing on this page that isn't scoped to a chapter: it is answered by
 * `canAnywhere` (src/lib/rbac/authorize.ts), which asks whether a grant holds
 * it *somewhere*. Every chapter role carries it, including `member` — the map
 * is where a member finds the rest of the organization, and holding a role in
 * a chapter is the whole of what it takes.
 */
const CHAPTER_MAP = ["global.chapters.map.view"] as const satisfies readonly Capability[];

/**
 * Putting a chapter's meetings in your own calendar.
 *
 * Its own group for the same reason CHAPTER_MAP is one: every chapter role
 * holds it, including `member`, so it can't live in a group built for the
 * people who administer something. Unlike the map it *is* chapter-scoped —
 * it is asked with `can(..., { chapterId })`, because a feed for this
 * chapter's calendar is authority over this chapter's calendar and a role in
 * a different one says nothing about it.
 */
const CALENDAR_SUBSCRIPTION = ["chapter.calendar.subscribe"] as const satisfies readonly Capability[];

/**
 * Everything a chapter can be asked to do about itself.
 *
 * LEVEL_ASSESSMENT is deliberately not in here. This list is what the chapter
 * `admin` role gets and what a global admin gets on top of the registry
 * capabilities, so anything added to it reaches both — which is right for
 * every capability a chapter exercises over itself, and wrong for the one it
 * doesn't.
 */
const ALL_CHAPTER_CAPABILITIES = [
  ...PEOPLE_ADMINISTRATION,
  ...ADDRESS_DISCLOSURE,
  ...EVENT_MANAGEMENT,
  ...PUBLIC_PAGE_EDITING,
  ...CHAPTER_SETTINGS,
] as const satisfies readonly Capability[];

// The two tables are declared with `satisfies` rather than an annotation so
// they keep the capability names in their types, which is what lets
// NoUngrantedCapability below read back what has actually been granted. The
// exports are widened again, because a list of specific literals won't accept
// `.includes(capability)` for an arbitrary Capability.
const CHAPTER_ROLES = {
  admin: [...ALL_CHAPTER_CAPABILITIES, ...CHAPTER_MAP, ...CALENDAR_SUBSCRIPTION],
  coordinator: [...EVENT_MANAGEMENT, ...CHAPTER_MAP, ...CALENDAR_SUBSCRIPTION],
  editor: [...PUBLIC_PAGE_EDITING, ...CHAPTER_SETTINGS, ...CHAPTER_MAP, ...CALENDAR_SUBSCRIPTION],
  // `member` is a role that grants nothing inside its own chapter and one
  // thing outside it: the map. Belonging is what the map is a picture of.
  member: [...CHAPTER_MAP, ...CALENDAR_SUBSCRIPTION],
} satisfies Record<Role, readonly Capability[]>;

export const CHAPTER_ROLE_CAPABILITIES: Record<Role, readonly Capability[]> = CHAPTER_ROLES;

/** The chapter list itself: opening a chapter, naming one, closing it, reopening it. */
const CHAPTER_REGISTRY = [
  "global.chapters.create",
  "global.chapters.rename",
  "global.chapters.remove",
  "global.chapters.reactivate",
  "global.chapters.import",
] as const satisfies readonly Capability[];

/** Handing out authority, which only the global host does. */
const AUTHORITY_GRANTING = [
  "global.admins.grant",
  "global.admins.revoke",
  "global.chapters.roles.grant",
  "global.chapters.roles.revoke",
] as const satisfies readonly Capability[];

/**
 * A global grant is scoped to no chapter, which is what makes it global: `can`
 * answers a chapter-scoped question from it whatever chapter is being asked
 * about. So a global admin administering every chapter is spelled out here —
 * every chapter capability, plus the two things only the global host does.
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
    ...ALL_CHAPTER_CAPABILITIES,
    ...LEVEL_ASSESSMENT,
    ...CHAPTER_MAP,
    ...CALENDAR_SUBSCRIPTION,
  ],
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

// Each admin section is linked on the strength of being able to *open* it, not
// to write anything in it — the view capability, never the mutation. The pages
// check for themselves regardless; this only decides what is worth showing.
export const ADMIN_NAV_CAPABILITIES = [
  { href: "/admin/roles", label: "Roles", capability: "chapter.roles.view" as const },
  { href: "/admin/design", label: "Design", capability: "chapter.design.view" as const },
  { href: "/admin/events", label: "Events", capability: "chapter.events.view" as const },
];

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
 * 1. Every capability here is checked somewhere. A capability nothing checks
 *    is a permission that doesn't exist; it reads as a guarantee and enforces
 *    nothing. (`chapter.settings.manage` was exactly that before this split —
 *    granted to two roles, never asked about, so the settings on the Design
 *    form were in truth governed by `chapter.content.edit`.)
 * 2. Splitting a capability never changes who can do what. A split replaces
 *    one name with several, and every role that held the old one holds all of
 *    the new ones — see the bundles below.
 */
export type Capability =
  // -- Global host: the chapter registry -----------------------------------
  | "global.chapters.create"
  | "global.chapters.remove"
  | "global.chapters.reactivate"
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
  // chose. `chapter.emails.view` is the one an editor lacks today.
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
  // -- A chapter's public page ----------------------------------------------
  | "chapter.design.view"
  | "chapter.content.edit"
  | "chapter.photo.manage"
  | "chapter.cochairs.assign"
  | "chapter.theme.edit"
  // -- A chapter's settings -------------------------------------------------
  // Whether the page is public at all is its own capability: it is the only
  // setting on the Design form that decides who may read the chapter, rather
  // than how the chapter reads.
  | "chapter.membership.settings.edit"
  | "chapter.visibility.edit"
  | "chapter.timezone.edit";

/**
 * What a caller must hold: one capability, or several that are all required.
 *
 * The tuple type is non-empty on purpose. An empty array would be vacuously
 * satisfied — `[].every(...)` is true — so a mistyped or programmatically
 * built requirement would authorize everyone rather than no one.
 */
export type CapabilityRequirement = Capability | readonly [Capability, ...Capability[]];

// The four bundles below are the four chapter capabilities this list replaced.
// Roles are assembled from them rather than from the flat list so that the
// split stays auditable: each bundle is exactly what one old capability meant,
// and the role table below reads the same as it did before the split.

/** Was `chapter.roles.grant`. */
const PEOPLE_ADMINISTRATION = [
  "chapter.roles.view",
  "chapter.roles.grant",
  "chapter.roles.revoke",
  "chapter.membership.requests.view",
  "chapter.membership.requests.decide",
] as const satisfies readonly Capability[];

/** Was `chapter.events.manage`. */
const EVENT_MANAGEMENT = [
  "chapter.events.view",
  "chapter.events.create",
  "chapter.events.cancel",
] as const satisfies readonly Capability[];

/**
 * Was `chapter.content.edit`. `chapter.members.view` belongs here because the
 * co-chair picker on the Design form lists the roster: reaching that form has
 * always meant seeing who holds a role in the chapter, and naming it doesn't
 * change that.
 */
const PUBLIC_PAGE_EDITING = [
  "chapter.design.view",
  "chapter.members.view",
  "chapter.content.edit",
  "chapter.photo.manage",
  "chapter.cochairs.assign",
  "chapter.theme.edit",
] as const satisfies readonly Capability[];

/** Was `chapter.settings.manage`. */
const CHAPTER_SETTINGS = [
  "chapter.membership.settings.edit",
  "chapter.visibility.edit",
  "chapter.timezone.edit",
] as const satisfies readonly Capability[];

/**
 * Reading another member's address stayed its own capability through the
 * split: administering people and reading their addresses are the same
 * permission today only because one role holds both.
 */
const ADDRESS_DISCLOSURE = ["chapter.emails.view"] as const satisfies readonly Capability[];

/** Everything there is to do inside a chapter. */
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
  admin: [...ALL_CHAPTER_CAPABILITIES],
  coordinator: [...EVENT_MANAGEMENT],
  editor: [...PUBLIC_PAGE_EDITING, ...CHAPTER_SETTINGS],
  member: [],
} satisfies Record<Role, readonly Capability[]>;

export const CHAPTER_ROLE_CAPABILITIES: Record<Role, readonly Capability[]> = CHAPTER_ROLES;

/** Was `global.chapters.manage`. */
const CHAPTER_REGISTRY = [
  "global.chapters.create",
  "global.chapters.remove",
  "global.chapters.reactivate",
] as const satisfies readonly Capability[];

/** Was `global.roles.grant`. */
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
 * It used to be a short-circuit at the top of `can`: global admin, return
 * true, table unread. That made this map decorative — emptying it changed
 * nothing — and left "a global admin may do everything" as the one rule the
 * capability list couldn't state or qualify. Written out, the list is again
 * the only thing that decides, and a capability that should *not* follow from
 * global admin can be left out of this row.
 *
 * Deriving the chapter half rather than listing it keeps the lockout risk
 * where it belongs: a capability added to a bundle reaches a global admin
 * automatically, and withholding one is a deliberate edit here.
 */
const GLOBAL_ROLES = {
  admin: [...CHAPTER_REGISTRY, ...AUTHORITY_GRANTING, ...ALL_CHAPTER_CAPABILITIES],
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
 * rather than out of the bundles that build them — a bundle spread into no
 * role grants nothing, and a check against the bundles would call it granted.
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

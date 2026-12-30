import type { WEBSITE_SITE } from "../auth/sso";
import type { Visibility } from "../accounts/visibility";

export type ChapterStatus = "active" | "removed";

export interface ChapterRow {
  id: string;
  slug: string;
  display_name: string;
  description: string;
  /** Its logo's key in the chapter-media bucket, or null — see apps/chapters' src/lib/r2/keys.ts. */
  logo_key: string | null;
  favicon_key: string | null;
  /** Its own site elsewhere, an https URL, or "". Read through ../chapters/links.ts's normalizeLinkUrl. */
  website: string;
  /** Why to join, or "" for the default — see ../chapters/membershipText.ts. Formatted text, as description is. */
  membership: string;
  /** JSON list for the members' page. Read it through ../chapters/resources.ts. */
  resources: string;
  timezone: string;
  /** Whether anyone may sign up; 0 for an invitation-only chapter, whose admins add its people. */
  accepting_members: 0 | 1;
  requires_approval: 0 | 1;
  theme_accent_key: string;
  /**
   * USPS two-letter code, or "" for a chapter that isn't on the chapter map
   * yet. Mirrors the CHECK in packages/database/migrations/0007_chapter_state.sql,
   * which names
   * the 50 states plus DC — see ../chapters/states.ts.
   */
  state_code: string;
  /**
   * Whether the chapter covers its whole state or a place within one —
   * packages/database/migrations/0015_chapter_scope.sql. A state has at most
   * one active state chapter.
   */
  scope: "state" | "local";
  /** The place a local chapter covers, or "" for a state chapter. */
  locality: string;
  /**
   * A key from CHAPTER_LEVELS — see ../chapters/levels.ts, which mirrors
   * the CHECK in packages/database/migrations/0008_chapter_level.sql. Never "": 'unassessed' is
   * a real member of the list, not an absent value.
   */
  chapter_level: string;
  /**
   * The Google Calendar this chapter's events now live on, or null if none
   * is configured yet. Normalized by apps/chapters' src/lib/events/googleCalendar.ts before
   * it's ever written here — never the raw link someone pasted.
   */
  google_calendar_id: string | null;
  /** The Luma calendar its page embeds, or null: an id from apps/chapters' src/lib/events/luma.ts. */
  luma_calendar_id: string | null;
  /**
   * JSON list of the chapter's links elsewhere. Read it through
   * ../chapters/links.ts, which re-validates every URL — never render
   * it directly.
   */
  links: string;
  /** 0 until a global admin publishes its site: only its own people and they see it (migration 0049). */
  published: 0 | 1;
  status: ChapterStatus;
  created_at: string;
  updated_at: string;
}

/** One photo in a chapter's gallery — migration 0031. */
export interface ChapterPhotoRow {
  id: string;
  chapter_id: string;
  key: string;
  uploaded_by: string | null;
  created_at: string;
}

export interface UserRow {
  id: string;
  email: string;
  /**
   * Their handle: set by the person themselves on /account; empty until they
   * do. It is the only name we may show others, to whoever
   * `handle_visibility` says — email addresses are never rendered to
   * visitors.
   */
  display_name: string;
  /**
   * Asked for on /join, editable on /account; empty for an account made
   * before migration 0023, by a grant, or not yet a member. Never shown
   * publicly — display_name is.
   */
  first_name: string;
  last_name: string;
  /** Their contact on the Squarespace site, once known — see ../squarespace/contacts.ts. */
  squarespace_contact_id: string | null;
  /** Their photo's key in the people-media bucket, or null for none — see ../accounts/photos.ts. */
  photo_key: string | null;
  /** Nothing reads it: the three below replaced it (migration 0042). */
  show_on_about: 0 | 1;
  /** Who may see each, as they choose on /account — see ../accounts/visibility.ts (migration 0042). */
  photo_visibility: Visibility;
  handle_visibility: Visibility;
  bio_visibility: Visibility;
  /** Whether they chose to be on the leadership page — see ./leadership.ts (migration 0042). */
  show_on_leadership: 0 | 1;
  /** What an admin is emailed of, each 1 until they say otherwise on /account: someone joining or asking to join a chapter they administer (migration 0030). */
  notify_chapter_changes: 0 | 1;
  /** Someone given a role in such a chapter (migration 0047). */
  notify_chapter_roles: 0 | 1;
  /** For a global admin, someone offering to take a team role (migration 0047). */
  notify_team_offers: 0 | 1;
  /** A short bio they write on /account, plain text; empty until they do (migration 0032). */
  bio: string;
  created_at: string;
  last_login_at: string | null;
  /** Whether they've followed a magic link mailed to `email`; set with last_login_at — see docs/data-model.md (migration 0035). */
  email_verified: 0 | 1;
  /**
   * Not a column: the name of the leadership-page person linked to the
   * account (people.user_id), or null. Every query reading accounts joins it
   * in (./users.ts, ACCOUNTS), because displayNameOf names an account
   * with no public name by it.
   */
  person_name: string | null;
}

/**
 * What a listing may disclose of a person beyond their public names, each
 * null for a reader not entitled to it: the address (`*.emails.view`) and the
 * first and last name they gave (`*.names.view`). See ./roles.ts,
 * disclosedColumns.
 */
export interface DisclosedColumns {
  email: string | null;
  first_name: string | null;
  last_name: string | null;
}

/** A listing's person, their names and photo, with only what the reader may see of DisclosedColumns. */
export type DisclosedPerson = Pick<UserRow, "display_name" | "person_name" | "photo_key"> & DisclosedColumns;

export interface SessionRow {
  id: string;
  user_id: string;
  host: string;
  created_at: string;
  last_seen_at: string;
  expires_at: string;
}

/** See migration 0018 and ../oidc. */
export interface OidcAuthorizationCodeRow {
  id: string;
  user_id: string;
  client_id: string;
  redirect_uri: string;
  /** base64url(SHA-256(code_verifier)) — only S256 is accepted. */
  code_challenge: string;
  nonce: string | null;
  consumed_at: string | null;
  expires_at: string;
  created_at: string;
}

export interface MagicLinkTokenRow {
  id: string;
  email: string;
  /** Only `login` is made or redeemed; the column's CHECK still allows `signup`. */
  purpose: "login" | "signup";
  /** Unused: made only by `signup` links. */
  chapter_id: string | null;
  /** Where to hand the browser back to after verifying — see migration 0005. */
  return_chapter_id: string | null;
  /** `website` to hand the browser back to the main website instead — see migration 0029. */
  return_site: typeof WEBSITE_SITE | null;
  /** The page to come back to, on whichever site the two above name, else the accounts host's — see migrations 0017 and 0029. */
  return_path: string | null;
  /** Whether /join asked for news, which following the link consents to — see migration 0024. */
  accepts_marketing: 0 | 1;
  consumed_at: string | null;
  expires_at: string;
  created_at: string;
}

/**
 * `chair` is a chapter's only: an admin it names as one of its
 * chairs. See db/roles.ts' CHAPTER_POSITIONS. `librarian` is Sortition
 * USA's only: someone who reviews what members suggest for the website's
 * library.
 */
export type Role = "chair" | "admin" | "editor" | "member" | "librarian";

export interface UserRoleRow {
  id: string;
  user_id: string;
  chapter_id: string | null;
  role: Role;
  granted_by: string | null;
  created_at: string;
}

export type MembershipRequestStatus = "pending" | "approved" | "denied";

export interface MembershipRequestRow {
  id: string;
  user_id: string;
  chapter_id: string;
  status: MembershipRequestStatus;
  requested_at: string;
  decided_at: string | null;
  decided_by: string | null;
}

export type RecurrenceType = "none" | "monthly" | "quarterly";
export type RecurrenceAnchor = "date" | "weekday" | "month_end";
export type EventLocationType = "custom" | "meeting_location";
export type EventStatus = "active" | "canceled";

export interface EventRow {
  id: string;
  chapter_id: string;
  title: string;
  description: string;
  recurrence_type: RecurrenceType;
  recurrence_anchor: RecurrenceAnchor;
  recurrence_weekday: number | null;
  recurrence_ordinal: number | null;
  recurrence_end_date: string | null;
  start_date: string;
  start_time: string;
  duration_minutes: number;
  location_type: EventLocationType;
  location_text: string | null;
  status: EventStatus;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface RememberedBrowserRow {
  id: string;
  user_id: string;
  created_at: string;
}

export interface CalendarFeedTokenRow {
  /** sha256(raw token) — the URL's own secret is never stored. */
  id: string;
  user_id: string;
  chapter_id: string;
  created_at: string;
  /** When a calendar client last fetched this feed; null until one does. */
  last_used_at: string | null;
}

export interface SsoHandoffTokenRow {
  id: string;
  user_id: string;
  /** The chapter it signs in to, or null for one naming `target_site`. */
  target_chapter_id: string | null;
  /** `website` for a handoff to the main website (migration 0028); null for a chapter's. */
  target_site: "website" | null;
  consumed_at: string | null;
  expires_at: string;
  created_at: string;
  /** sha256(nonce cookie) — binds the token to the browser that minted it. */
  browser_nonce: string | null;
}

/** An office of the organization (migration 0042), which names its holder and grants nothing. */
export interface TitleRow {
  id: string;
  name: string;
}

/** A national volunteer team (migration 0032), the global admin's to add, name and describe. */
export interface TeamRow {
  id: string;
  name: string;
  description: string;
}

/** A role on a team (migration 0040): its lead, or one of its own. Volunteering isn't one. */
export interface TeamRoleRow {
  id: string;
  team_id: string;
  name: string;
  /** How many may hold it at once; null is no limit. */
  max_holders: number | null;
  is_lead: 0 | 1;
}

/** A random selection of members — migration 0058, which says what each step and setting is. */
export interface SelectionRow {
  id: string;
  /** Null for a national one. */
  chapter_id: string | null;
  /** The chapter's name, as every query reading selections gives it. */
  chapter_name: string | null;
  title: string;
  description: string;
  status: "draft" | "published" | "frozen" | "drawn" | "cancelled";
  seats: number;
  alternates: number;
  /** JSON list of feature keys (../selections/features.ts). */
  features: string;
  /** JSON object of percentages by cell, or null to follow the pool. */
  shares: string | null;
  participation: "opt_in" | "opt_out";
  min_age: number | null;
  min_days_member: number | null;
  /** JSON list of the states and territories included, or null for anywhere. */
  residences: string | null;
  exclude_board: 0 | 1;
  confirmed_email_only: 0 | 1;
  created_by: string | null;
  created_at: string;
  published_at: string | null;
  frozen_at: string | null;
  drawn_at: string | null;
  cancelled_at: string | null;
  cancel_reason: string;
}

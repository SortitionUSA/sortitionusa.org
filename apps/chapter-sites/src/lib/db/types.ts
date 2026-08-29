export type ChapterVisibility = "public" | "members_only";
export type ChapterStatus = "active" | "removed";

export interface ChapterRow {
  id: string;
  slug: string;
  display_name: string;
  description: string;
  group_photo_key: string | null;
  timezone: string;
  accepting_members: 0 | 1;
  requires_approval: 0 | 1;
  visibility: ChapterVisibility;
  /** Serialized rich-text document JSON — see src/lib/richtext/. Never HTML. */
  meeting_location_doc: string;
  theme_accent_key: string;
  status: ChapterStatus;
  created_at: string;
  updated_at: string;
}

export interface UserRow {
  id: string;
  email: string;
  created_at: string;
  last_login_at: string | null;
}

export interface SessionRow {
  id: string;
  user_id: string;
  host: string;
  created_at: string;
  last_seen_at: string;
  expires_at: string;
}

export type MagicLinkPurpose = "login" | "signup";

export interface MagicLinkTokenRow {
  id: string;
  email: string;
  purpose: MagicLinkPurpose;
  /** For a signup, the chapter being joined. */
  chapter_id: string | null;
  /** Where to hand the browser back to after verifying — see migration 0005. */
  return_chapter_id: string | null;
  consumed_at: string | null;
  expires_at: string;
  created_at: string;
}

export type Role = "admin" | "coordinator" | "editor" | "member";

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
export type RecurrenceAnchor = "date" | "weekday";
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

export interface SsoHandoffTokenRow {
  id: string;
  user_id: string;
  target_chapter_id: string | null;
  consumed_at: string | null;
  expires_at: string;
  created_at: string;
  /** sha256(nonce cookie) — binds the token to the browser that minted it. */
  browser_nonce: string | null;
}

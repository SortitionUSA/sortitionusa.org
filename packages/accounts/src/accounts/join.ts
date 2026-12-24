import { getChapterBySlug } from "../db/chapters";
import { createMembershipRequest } from "../db/membership";
import { grantRole, isChapterMember } from "../db/roles";
import type { UnfinishedJoin } from "../db/joinProgress";
import type { ChapterChange } from "./chapterNotice";
import type { ChapterRow } from "../db/types";

/**
 * Becoming a member, the step after proving an address (apps/chapters' docs/auth.md,
 * "Signing up"). Signing up only signs a person in; here they join Sortition
 * USA, and the chapter they started from if there was one.
 */

/** The chapter named by `slug`, if it can be joined now; null for none, or one that can't. */
export async function joinableChapter(
  db: D1Database,
  slug: string | null | undefined,
): Promise<ChapterRow | null> {
  if (!slug) return null;
  const chapter = await getChapterBySlug(db, slug);
  return chapter && chapter.status === "active" && chapter.published && chapter.accepting_members
    ? chapter
    : null;
}

/** The main website's /join, for the chapter named by `chapterSlug` if any, with `params`. */
export function joinPath(
  chapterSlug: string | null | undefined,
  params: Record<string, string> = {},
): string {
  return `/join?${new URLSearchParams({ ...(chapterSlug && { chapter: chapterSlug }), ...params })}`;
}

/** Where a join left unfinished carries on: the welcome, with its questionnaire. */
export function resumeJoinPath(join: UnfinishedJoin): string {
  return joinPath(join.chapterSlug, { step: "welcome", ...(join.awaitingApproval && { pending: "1" }) });
}

/**
 * Makes the user a national member, and joins `chapter` too: at once, or by
 * asking, for one that approves its members. Joining Sortition USA isn't a
 * chapter's to approve, so an applicant is a national member either way. A
 * blocked address is refused by grantRole (BlockedEmailError). Someone
 * already in the chapter asks nothing of it. `news` is what the chapter's
 * admins are to be told (./chapterNotice.ts): a new member, a new request, or
 * nothing.
 */
export async function joinAsMember(
  db: D1Database,
  userId: string,
  chapter: ChapterRow | null,
): Promise<{ awaitingApproval: boolean; news: ChapterChange | null }> {
  await grantRole(db, userId, null, "member", null);
  if (!chapter) return { awaitingApproval: false, news: null };
  if (await isChapterMember(db, chapter.id, userId)) return { awaitingApproval: false, news: null };
  if (chapter.requires_approval) {
    const requested = await createMembershipRequest(db, userId, chapter.id);
    return { awaitingApproval: true, news: requested ? { kind: "requested" } : null };
  }
  const { chapterGrant } = await grantRole(db, userId, chapter.id, "member", null);
  return { awaitingApproval: false, news: chapterGrant === "new-member" ? { kind: "signed-up" } : null };
}

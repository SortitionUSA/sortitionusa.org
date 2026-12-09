import { getChapterBySlug } from "../db/chapters";
import { createMembershipRequest } from "../db/membership";
import { grantRole } from "../db/roles";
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
  return chapter && chapter.status === "active" && chapter.accepting_members ? chapter : null;
}

/**
 * Makes the user a national member, and joins `chapter` too: at once, or by
 * asking, for one that approves its members. Joining Sortition USA isn't a
 * chapter's to approve, so an applicant is a national member either way. A
 * blocked address is refused by grantRole (BlockedEmailError).
 * `joinedChapter` is grantRole's: whether the chapter has someone new to tell
 * its admins about.
 */
export async function joinAsMember(
  db: D1Database,
  userId: string,
  chapter: ChapterRow | null,
): Promise<{ awaitingApproval: boolean; joinedChapter: boolean }> {
  await grantRole(db, userId, null, "member", null);
  if (!chapter) return { awaitingApproval: false, joinedChapter: false };
  if (chapter.requires_approval) {
    await createMembershipRequest(db, userId, chapter.id);
    return { awaitingApproval: true, joinedChapter: false };
  }
  const { joinedChapter } = await grantRole(db, userId, chapter.id, "member", null);
  return { awaitingApproval: false, joinedChapter };
}

import { emailHtml } from "@sortitionusa/astro/email/layout";
import { senderOf, sendEmail, type Email, type ResendEnv } from "@sortitionusa/astro/email/send";
import { getChapterById } from "../db/chapters";
import { listChapterAdmins } from "../db/roles";
import { getUserById } from "../db/users";
import type { Role, UserRow } from "../db/types";
import { CHAPTER_ROLE_CAPABILITIES } from "../rbac/capabilities";
import { displayNameOf, memberLabel, type PublicNames } from "./profile";

/**
 * Telling a chapter's admins it has a new member: someone who held no role in
 * it now holds one, however they came to (grantRole's `joinedChapter`). Each
 * of its admins gets an email, except whoever made the change and the new
 * member themselves, who both know.
 */

/** The account that made someone a member: the signed-in user doing it. */
type Actor = Pick<UserRow, "id"> & PublicNames;

/**
 * How they came to be in the chapter: signing up on the website, an admin
 * approving their request, or an admin granting them a role — on the
 * chapter's Roles page, or the global admin's chapter dialog. The first two
 * make them a `member`; a grant can make them anything.
 */
export type HowJoined =
  | { kind: "joined" }
  | { kind: "approved"; by: Actor }
  | { kind: "added"; by: Actor; role: Role; from: "chapter" | "global" };

export interface NewMember {
  chapterId: string;
  memberId: string;
  how: HowJoined;
}

/**
 * What telling them needs from the app doing it: the response to wait on, the
 * environment to send from (without a key, locally, nothing is sent), and
 * where a chapter's admin Members page is, as that app reaches it.
 */
export interface NoticeScope {
  waitUntil: (promise: Promise<unknown>) => void;
  env: Omit<ResendEnv, "RESEND_API_KEY"> & { RESEND_API_KEY?: string; DB: D1Database };
  membersUrl: (chapterSlug: string) => string;
}

/**
 * Whether the email names the new member by their address: only if the role
 * it goes to may read the chapter's addresses, so the email discloses no more
 * than the Members page would.
 */
const ADMINS_SEE_ADDRESSES = CHAPTER_ROLE_CAPABILITIES.admin.includes("chapter.emails.view");

/** The emails, one per admin to tell, that a chapter has a new member. */
export async function newMemberNotices(
  db: D1Database,
  news: NewMember,
  membersUrl: NoticeScope["membersUrl"],
): Promise<Omit<Email, "from">[]> {
  const actor = news.how.kind === "joined" ? null : news.how.by;
  const [chapter, member, admins] = await Promise.all([
    getChapterById(db, news.chapterId),
    getUserById(db, news.memberId),
    listChapterAdmins(db, news.chapterId),
  ]);
  if (!chapter || !member) return [];
  const recipients = admins.filter((admin) => admin.id !== news.memberId && admin.id !== actor?.id);
  if (recipients.length === 0) return [];

  const name = chapter.display_name;
  const who = memberLabel(member, { withEmail: ADMINS_SEE_ADDRESSES });
  // An actor's address is not a chapter member's to disclose: a global admin's needn't be one.
  const by = (actor && displayNameOf(actor)) ?? "An admin";
  const role = news.how.kind === "added" ? news.how.role : "member";
  // The role is said only when it is more than belonging: every way in makes a member.
  const as = role === "member" ? "" : ` as ${/^[aeiou]/.test(role) ? "an" : "a"} ${role}`;
  const sentence =
    news.how.kind === "joined"
      ? `${who} joined ${name} by signing up on the Sortition USA website.`
      : news.how.kind === "approved"
        ? `${by} approved ${who}'s request to join ${name}.`
        : `${by} added ${who} to ${name}${as}, from ${
            news.how.from === "chapter" ? "the chapter's Roles page" : "the global admin"
          }.`;
  const heading = `New ${role} of ${name}`;
  const link = membersUrl(chapter.slug);
  const footer = `You're getting this because you're an admin of ${name}.`;

  return recipients.map((admin) => ({
    to: admin.email,
    subject: heading,
    html: emailHtml({
      heading,
      paragraphs: [sentence],
      button: { label: "See the members", href: link },
      footer,
    }),
    text: [heading, "", sentence, "", `See the members: ${link}`, "", footer, ""].join("\n"),
  }));
}

/** Sends newMemberNotices after the response, so joining never waits on Resend or fails for it. */
export function tellChapterAdminsLater(scope: NoticeScope, news: NewMember): void {
  scope.waitUntil(
    tellChapterAdmins(scope, news).catch((error) => console.error("Couldn't tell a chapter's admins", error)),
  );
}

async function tellChapterAdmins({ env, membersUrl }: NoticeScope, news: NewMember): Promise<void> {
  const notices = await newMemberNotices(env.DB, news, membersUrl);
  if (notices.length === 0) return;
  const apiKey = env.RESEND_API_KEY;
  if (!apiKey) {
    console.info(`No RESEND_API_KEY: not telling ${notices.length} admin(s) of a new member`);
    return;
  }
  const sent = await Promise.allSettled(
    notices.map((notice) => sendEmail(apiKey, { ...senderOf(env), ...notice })),
  );
  for (const result of sent) {
    if (result.status === "rejected") console.error("Couldn't tell a chapter admin", result.reason);
  }
}

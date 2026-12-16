import { emailHtml } from "@sortitionusa/astro/email/layout";
import { senderOf, sendEmail, type Email, type ResendEnv } from "@sortitionusa/astro/email/send";
import { getChapterById } from "../db/chapters";
import { listChapterNoticeRecipients, type ChapterGrant, type ChapterPosition } from "../db/roles";
import { getUserById } from "../db/users";
import type { Role, UserRow } from "../db/types";
import { CHAPTER_ROLE_CAPABILITIES, GLOBAL_ROLE_CAPABILITIES } from "../rbac/capabilities";
import { displayNameOf, memberLabel, type PublicNames } from "./profile";

/**
 * Telling a chapter's admins its people changed: someone joined it, asked to
 * join it, or was given a role beyond membership. Each of its admins, and each
 * global admin, gets an email — except whoever made the change and the person
 * it is about, who both know, and anyone who turned these off on /account.
 */

/** The account that made the change: the signed-in user doing it. */
type Actor = Pick<UserRow, "id"> & PublicNames;

/**
 * What happened. Signing up on the website, or an admin approving a request,
 * makes someone a `member`; an admin's grant can make them anything — `added`
 * for someone new to the chapter, `promoted` for one of its people given a
 * further role.
 */
export type ChapterChange =
  | { kind: "signed-up" }
  | { kind: "requested" }
  | { kind: "approved"; by: Actor }
  | { kind: "added"; by: Actor; role: Role }
  | { kind: "promoted"; by: Actor; role: Exclude<ChapterPosition, "member"> };

export interface ChapterNews {
  chapterId: string;
  /** Who it is about. */
  memberId: string;
  change: ChapterChange;
}

/**
 * What telling them needs from the app doing it: the response to wait on, the
 * environment to send from (without a key, locally, nothing is sent), and
 * where a chapter's site and everyone's account page are, as that app reaches
 * them.
 */
export interface NoticeScope {
  waitUntil: (promise: Promise<unknown>) => void;
  env: Omit<ResendEnv, "RESEND_API_KEY"> & { RESEND_API_KEY?: string; DB: D1Database };
  chapterOrigin: (chapterSlug: string) => string;
  accountUrl: string;
}

/**
 * The news of an admin's grant (grantRole's ChapterGrant): someone new to the
 * chapter, or one of its people given a role beyond membership. Another
 * `member` grant to someone already holding a role is no news.
 */
export function grantNews(grant: ChapterGrant | null, by: Actor, role: Role): ChapterChange | null {
  if (grant === "new-member") return { kind: "added", by, role };
  if (grant === "new-role" && role !== "member") return { kind: "promoted", by, role };
  return null;
}

/** Tells the chapter's admins of an admin's grant, if it is news (grantNews). */
export function tellOfGrantLater(
  scope: NoticeScope,
  grant: { chapterId: string; memberId: string; by: Actor; role: Role; written: ChapterGrant | null },
): void {
  const change = grantNews(grant.written, grant.by, grant.role);
  if (change) tellChapterAdminsLater(scope, { chapterId: grant.chapterId, memberId: grant.memberId, change });
}

/**
 * Whether the email names the person by their address: only if every role it
 * goes to may read the chapter's addresses, so the email discloses no more
 * than the Members page would.
 */
const RECIPIENTS_SEE_ADDRESSES = [
  CHAPTER_ROLE_CAPABILITIES.admin,
  GLOBAL_ROLE_CAPABILITIES.admin ?? [],
].every((held) => held.includes("chapter.emails.view"));

const article = (role: ChapterPosition) => (/^[aeiou]/.test(role) ? "an" : "a");

/** The emails, one per admin to tell, of a change to a chapter's people. */
export async function chapterNotices(
  db: D1Database,
  news: ChapterNews,
  { chapterOrigin, accountUrl }: Pick<NoticeScope, "chapterOrigin" | "accountUrl">,
): Promise<Omit<Email, "from">[]> {
  const { change } = news;
  const actor = "by" in change ? change.by : null;
  const [chapter, member, admins] = await Promise.all([
    getChapterById(db, news.chapterId),
    getUserById(db, news.memberId),
    listChapterNoticeRecipients(db, news.chapterId),
  ]);
  if (!chapter || !member) return [];
  const recipients = admins.filter((admin) => admin.id !== news.memberId && admin.id !== actor?.id);
  if (recipients.length === 0) return [];

  const name = chapter.display_name;
  const who = memberLabel(member, { withEmail: RECIPIENTS_SEE_ADDRESSES });
  // An actor's address is not a chapter member's to disclose: a global admin's needn't be one.
  const by = (actor && displayNameOf(actor)) ?? "An admin";
  const origin = chapterOrigin(chapter.slug);
  const { heading, sentence, button } = describe(change, { name, who, by, origin });

  return recipients.map((admin) => {
    const footer = `You're getting this because you're ${
      admin.global ? "a global admin of Sortition USA" : `an admin of ${name}`
    }. To stop these emails, turn them off on your account page: ${accountUrl}`;
    return {
      to: admin.email,
      subject: heading,
      html: emailHtml({ heading, paragraphs: [sentence], button, footer }),
      text: [heading, "", sentence, "", `${button.label}: ${button.href}`, "", footer, ""].join("\n"),
    };
  });
}

/** What an email says of `change`: its heading, its one sentence, and where its button goes. */
function describe(
  change: ChapterChange,
  { name, who, by, origin }: { name: string; who: string; by: string; origin: string },
) {
  const members = { label: "See the members", href: `${origin}/members` };
  switch (change.kind) {
    case "signed-up":
      return {
        heading: `New member of ${name}`,
        sentence: `${who} joined ${name} by signing up on the Sortition USA website.`,
        button: members,
      };
    case "requested":
      return {
        heading: `Request to join ${name}`,
        sentence: `${who} signed up on the Sortition USA website and asked to join ${name}. Approve or deny the request on the chapter's Members page.`,
        button: { label: "See the request", href: `${origin}/members` },
      };
    case "approved":
      return {
        heading: `New member of ${name}`,
        sentence: `${by} approved ${who}'s request to join ${name}.`,
        button: members,
      };
    case "added":
      // The role is said only when it is more than belonging: every way in makes a member.
      return {
        heading: `New ${change.role} of ${name}`,
        sentence: `${by} added ${who} to ${name}${
          change.role === "member" ? "" : ` as ${article(change.role)} ${change.role}`
        }.`,
        button: members,
      };
    case "promoted":
      return {
        heading: `New ${change.role} of ${name}`,
        sentence: `${by} made ${who} ${article(change.role)} ${change.role} of ${name}.`,
        button: members,
      };
  }
}

/** Sends chapterNotices after the response, so the change never waits on Resend or fails for it. */
export function tellChapterAdminsLater(scope: NoticeScope, news: ChapterNews): void {
  scope.waitUntil(
    tellChapterAdmins(scope, news).catch((error) => console.error("Couldn't tell a chapter's admins", error)),
  );
}

async function tellChapterAdmins(scope: NoticeScope, news: ChapterNews): Promise<void> {
  const { env } = scope;
  const notices = await chapterNotices(env.DB, news, scope);
  if (notices.length === 0) return;
  const apiKey = env.RESEND_API_KEY;
  if (!apiKey) {
    console.info(`No RESEND_API_KEY: not telling ${notices.length} admin(s) of a chapter change`);
    return;
  }
  const sent = await Promise.allSettled(
    notices.map((notice) => sendEmail(apiKey, { ...senderOf(env), ...notice })),
  );
  for (const result of sent) {
    if (result.status === "rejected") console.error("Couldn't tell a chapter admin", result.reason);
  }
}

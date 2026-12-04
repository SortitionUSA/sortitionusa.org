import {
  countRecentUnconsumedTokens,
  createMagicLinkToken,
  consumeMagicLinkToken,
  isThrottled,
  peekMagicLinkToken,
} from "../db/magicLinks";
import { createMembershipRequest } from "../db/membership";
import { grantRole } from "../db/roles";
import { isEmailBlocked } from "../db/revocations";
import { BlockedEmailError } from "../accounts/blocks";
import { findOrCreateUser, getUserByEmail, markUserLoggedIn } from "../db/users";
import { getChapterById } from "../db/chapters";
import type { MagicLinkPurpose, UserRow } from "../db/types";
import { magicLinkEmailHtml, magicLinkEmailText, sendEmail, type EmailEnv } from "./email";
import { generateToken, hashToken } from "./tokens";

export interface RequestMagicLinkInput {
  email: string;
  purpose: MagicLinkPurpose;
  /** For a signup, the chapter being joined. */
  chapterId: string | null;
  /**
   * Where to hand the browser back to once verified. Recorded on the token
   * rather than kept in a cookie: the link is often opened on a different
   * device from the one that asked for it, and the chapter it started at is
   * the whole point of the return trip.
   */
  returnChapterId?: string | null;
  /**
   * For a login started on the global host, the page there to come back to
   * — the wiki's sign-in request, say. Recorded on the token for the reason
   * above, and only when there is no chapter to return to.
   */
  returnPath?: string | null;
  chapterName?: string;
  verifyUrlBase: string; // e.g. https://chapters.sortitionusa.org/api/auth/verify
}

/**
 * Issues (and emails) a magic link, unless the email is currently throttled
 * or (for `login`) doesn't correspond to an existing account. Both of those
 * cases return normally without sending anything, so the caller can always
 * show the same generic "check your email" message and avoid leaking account
 * existence or throttling to the requester.
 */
export interface RequestMagicLinkOptions {
  /**
   * Test/dev-only hook (see src/middleware.ts's ENABLE_DEV_TENANT_HEADER
   * flag). When provided, the raw token is handed to this callback instead
   * of being emailed — lets e2e tests complete the magic-link flow without a
   * real email provider. Never wired up outside local dev / CI.
   */
  debugCapture?: (rawToken: string, email: string) => Promise<void>;
}

export async function requestMagicLink(
  db: D1Database,
  env: EmailEnv,
  input: RequestMagicLinkInput,
  opts: RequestMagicLinkOptions = {},
): Promise<void> {
  const normalizedEmail = input.email.trim().toLowerCase();
  if (!normalizedEmail || !normalizedEmail.includes("@")) return;
  // A revoked address gets no link, quietly, like an unknown one: the same
  // "check your email" page either way, so the form says nothing about who
  // is blocked.
  if (await isEmailBlocked(db, normalizedEmail)) return;

  if (input.purpose === "login") {
    const existing = await getUserByEmail(db, normalizedEmail);
    if (!existing) return;
  }

  const recentCount = await countRecentUnconsumedTokens(db, normalizedEmail, input.purpose);
  if (isThrottled(recentCount)) return;

  const rawToken = generateToken();
  const hashed = await hashToken(rawToken);
  await createMagicLinkToken(
    db,
    hashed,
    normalizedEmail,
    input.purpose,
    input.chapterId,
    input.returnChapterId ?? null,
    input.returnPath ?? null,
  );

  if (opts.debugCapture) {
    await opts.debugCapture(rawToken, normalizedEmail);
    return;
  }

  const link = `${input.verifyUrlBase}?token=${encodeURIComponent(rawToken)}`;
  try {
    const body = { link, purpose: input.purpose, chapterName: input.chapterName };
    await sendEmail(env, {
      to: normalizedEmail,
      subject: input.purpose === "signup" ? "Confirm your sign-up" : "Your login link",
      html: magicLinkEmailHtml(body),
      text: magicLinkEmailText(body),
    });
  } catch (error) {
    // Swallow deliberately. Every other path through this function returns
    // normally so the caller can always render the same generic "check your
    // email" page; letting a provider outage 500 here would turn the
    // response into an account-existence oracle, since unknown emails always
    // return quietly above.
    console.error("Failed to send magic link email", error);
  }
}

/**
 * The email a live link would sign the browser in as, without consuming it —
 * so /api/auth/verify can ask before replacing an existing session with a
 * different account's. Returns null for anything the redemption would reject
 * anyway (unknown, expired, already used), letting the caller fall through to
 * the normal invalid-token path.
 */
export async function peekMagicLink(db: D1Database, rawToken: string): Promise<{ email: string } | null> {
  const row = await peekMagicLinkToken(db, await hashToken(rawToken));
  return row ? { email: row.email } : null;
}

export type VerifyMagicLinkResult =
  | { outcome: "invalid" }
  | { outcome: "logged_in"; user: UserRow; returnChapterId: string | null; returnPath: string | null }
  | {
      outcome: "signed_up";
      user: UserRow;
      /** The chapter joined, or null for joining Sortition USA alone. */
      chapterId: string | null;
      returnChapterId: string | null;
      membershipPending: boolean;
    };

export async function verifyMagicLink(db: D1Database, rawToken: string): Promise<VerifyMagicLinkResult> {
  const hashed = await hashToken(rawToken);
  const tokenRow = await consumeMagicLinkToken(db, hashed);
  if (!tokenRow) return { outcome: "invalid" };
  // Asked again here for a link mailed before the address was blocked.
  if (await isEmailBlocked(db, tokenRow.email)) return { outcome: "invalid" };

  if (tokenRow.purpose === "login") {
    const user = await getUserByEmail(db, tokenRow.email);
    if (!user) return { outcome: "invalid" };
    await markUserLoggedIn(db, user.id);
    return {
      outcome: "logged_in",
      user,
      returnChapterId: tokenRow.return_chapter_id,
      returnPath: tokenRow.return_path,
    };
  }

  // signup — naming a chapter, which must still be joinable, or none, which
  // is joining Sortition USA alone: national membership, which a chapter can
  // be joined on top of later.
  const chapter = tokenRow.chapter_id ? await getChapterById(db, tokenRow.chapter_id) : null;
  if (tokenRow.chapter_id && (!chapter || chapter.status !== "active" || !chapter.accepting_members)) {
    return { outcome: "invalid" };
  }

  const user = await findOrCreateUser(db, tokenRow.email);
  await markUserLoggedIn(db, user.id);
  // Every sign-up joins Sortition USA, whatever a chapter decides — an
  // applicant waiting on one's approval included. A block that landed since
  // the check above refuses it, and the link with it.
  try {
    await grantRole(db, user.id, null, "member", null);
  } catch (error) {
    if (error instanceof BlockedEmailError) return { outcome: "invalid" };
    throw error;
  }

  if (!chapter) {
    return { outcome: "signed_up", user, chapterId: null, returnChapterId: null, membershipPending: false };
  }

  if (chapter.requires_approval) {
    await createMembershipRequest(db, user.id, chapter.id);
    return {
      outcome: "signed_up",
      user,
      chapterId: chapter.id,
      returnChapterId: tokenRow.return_chapter_id ?? chapter.id,
      membershipPending: true,
    };
  }

  await grantRole(db, user.id, chapter.id, "member", null);
  return {
    outcome: "signed_up",
    user,
    chapterId: chapter.id,
    returnChapterId: tokenRow.return_chapter_id ?? chapter.id,
    membershipPending: false,
  };
}

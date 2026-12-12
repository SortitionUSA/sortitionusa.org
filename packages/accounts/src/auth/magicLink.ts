import {
  countRecentUnconsumedTokens,
  createMagicLinkToken,
  consumeMagicLinkToken,
  isThrottled,
  peekMagicLinkToken,
} from "../db/magicLinks";
import { isEmailBlocked } from "../db/revocations";
import { findOrCreateUser, getUserByEmail, markUserLoggedIn } from "../db/users";
import type { MagicLinkPurpose, MagicLinkTokenRow, UserRow } from "../db/types";
import { senderOf, sendEmail } from "@sortitionusa/astro/email/send";
import { magicLinkEmailHtml, magicLinkEmailText, type EmailEnv } from "./magicLinkEmail";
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
  /** `website` to hand the browser back to the main website instead of a chapter. */
  returnSite?: MagicLinkTokenRow["return_site"];
  /**
   * The page to come back to, on the chapter or website above, or for a login
   * with neither, on the accounts host — the wiki's sign-in request, say.
   * Recorded on the token for the reason above.
   */
  returnPath?: string | null;
  /**
   * Whether the form asked to be sent news: a sign-up's, or /join's for an address nobody has
   * proven. Only following the link consents, so it is kept on the token, and the mail says so.
   */
  acceptsMarketing?: boolean;
  chapterName?: string;
  verifyUrlBase: string; // e.g. https://accounts.sortitionusa.org/api/auth/verify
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
  debugCapture?: (rawToken: string, email: string, link: string) => Promise<void>;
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
    input.returnSite ?? null,
    input.returnPath ?? null,
    input.acceptsMarketing === true,
  );

  const link = `${input.verifyUrlBase}?token=${encodeURIComponent(rawToken)}`;
  if (opts.debugCapture) {
    await opts.debugCapture(rawToken, normalizedEmail, link);
    return;
  }

  try {
    const body = {
      link,
      purpose: input.purpose,
      chapterName: input.chapterName,
      acceptsMarketing: input.acceptsMarketing === true,
    };
    await sendEmail(env.RESEND_API_KEY, {
      ...senderOf(env),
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
  | {
      outcome: "logged_in";
      user: UserRow;
      returnChapterId: string | null;
      returnSite: MagicLinkTokenRow["return_site"];
      returnPath: string | null;
      /** Whether the form that mailed the link asked to be sent news. */
      acceptsMarketing: boolean;
    }
  | {
      outcome: "signed_up";
      user: UserRow;
      /** The chapter the sign-up started from, for /join to offer; null for none. */
      chapterId: string | null;
      /** Whether the sign-up form asked to be sent news. */
      acceptsMarketing: boolean;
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
      returnSite: tokenRow.return_site,
      returnPath: tokenRow.return_path,
      acceptsMarketing: tokenRow.accepts_marketing === 1,
    };
  }

  // signup — the address is proven, and that is all: the account is made and
  // signed in, and becoming a member is the next step, /join
  // (lib/accounts/join.ts), which asks for their names first.
  const user = await findOrCreateUser(db, tokenRow.email);
  await markUserLoggedIn(db, user.id);
  return {
    outcome: "signed_up",
    user,
    chapterId: tokenRow.chapter_id,
    acceptsMarketing: tokenRow.accepts_marketing === 1,
  };
}

/**
 * Where a link goes in place of an email, away from a deployment: none sends
 * one locally. The e2e and integration suites (ENABLE_DEV_TENANT_HEADER) read
 * it back from the database (apps/chapters' src/pages/api/test/last-token.ts);
 * the dev servers (`DEPLOYMENT` "local", the top level of a wrangler.jsonc,
 * which nothing deploys) print it, for whoever is running them to follow.
 * Both apps issue links — chapters' sign-in forms and the main website's
 * /join — so both pass their env through this one.
 */
export function magicLinkCapture(
  db: D1Database,
  env: { ENABLE_DEV_TENANT_HEADER?: string; DEPLOYMENT?: string },
  purpose: MagicLinkPurpose,
): RequestMagicLinkOptions["debugCapture"] {
  if (env.ENABLE_DEV_TENANT_HEADER === "true") {
    return async (rawToken: string, normalizedEmail: string) => {
      await db
        .prepare(
          `INSERT INTO dev_magic_link_debug (email, purpose, raw_token)
           VALUES (?, ?, ?)
           ON CONFLICT(email, purpose) DO UPDATE SET raw_token = excluded.raw_token, created_at = datetime('now')`,
        )
        .bind(normalizedEmail, purpose, rawToken)
        .run();
    };
  }
  if (env.DEPLOYMENT === "local") {
    return async (_rawToken: string, normalizedEmail: string, link: string) => {
      console.log(`The ${purpose} link for ${normalizedEmail}: ${link}`);
    };
  }
  return undefined;
}

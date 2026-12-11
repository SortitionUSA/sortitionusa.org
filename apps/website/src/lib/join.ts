// Becoming a member, apart from its page (src/pages/join.astro): reading the sign-up form and
// making the member. See README.md, "Joining", for the steps and why each is as it is.

import { env } from "cloudflare:workers";
import { WEBSITE_SITE } from "@sortitionusa/accounts/auth/sso";
import { generateToken, hashToken } from "@sortitionusa/accounts/auth/tokens";
import { magicLinkCapture, requestMagicLink } from "@sortitionusa/accounts/auth/magicLink";
import { joinAsMember } from "@sortitionusa/accounts/accounts/join";
import { tellChapterAdminsLater } from "@sortitionusa/accounts/accounts/chapterNotice";
import {
  MAX_DISPLAY_NAME_LENGTH,
  MAX_NAME_PART_LENGTH,
  fullName,
} from "@sortitionusa/accounts/accounts/profile";
import { isEmailBlocked } from "@sortitionusa/accounts/db/revocations";
import { createUserIfNew, setUserProfile } from "@sortitionusa/accounts/db/users";
import { startMemberSurvey } from "@sortitionusa/accounts/db/memberSurveys";
import type { ChapterRow, UserRow } from "@sortitionusa/accounts/db/types";
import { syncContactLater } from "@sortitionusa/accounts/squarespace/contacts";
import { accountsOrigin, chapterOrigin } from "./accounts";
import { EMAIL_ADDRESS } from "./emailAddress.mjs";
import { formText } from "./form";

export interface JoinValues {
  firstName: string;
  lastName: string;
  email: string;
  news: boolean;
  mission: boolean;
  conduct: boolean;
}

export type JoinField = "firstName" | "lastName" | "email" | "mission" | "conduct";

export const MAX_EMAIL_LENGTH = 254;

/**
 * The browser's one-time token for the questionnaire after joining signed out (packages/accounts'
 * db/memberSurveys.ts). Host-only and HttpOnly, as every token cookie is; `__Host-` requires the
 * whole site's path, and only /join reads it.
 */
export const SURVEY_COOKIE = "__Host-join_survey";
export const SURVEY_COOKIE_OPTIONS = {
  path: "/",
  httpOnly: true,
  secure: true,
  sameSite: "lax",
  maxAge: 60 * 60,
} as const;

/**
 * What the sign-up form sent, trimmed, and what's wrong with it, by field. Someone signed in joins
 * as their account's address, whatever the form says.
 */
export function readJoin(
  form: FormData,
  signedInEmail: string | null,
): { values: JoinValues; errors: Partial<Record<JoinField, string>> } {
  const values: JoinValues = {
    firstName: formText(form, "firstName"),
    lastName: formText(form, "lastName"),
    email: signedInEmail ?? formText(form, "email").toLowerCase(),
    news: form.get("news") === "true",
    mission: form.get("mission") === "true",
    conduct: form.get("conduct") === "true",
  };
  const errors: Partial<Record<JoinField, string>> = {};
  for (const field of ["firstName", "lastName"] as const) {
    if (!values[field]) errors[field] = "This is required.";
    else if (Array.from(values[field]).length > MAX_NAME_PART_LENGTH) {
      errors[field] = `Keep this under ${MAX_NAME_PART_LENGTH} characters.`;
    }
  }
  if (!values.email) errors.email = "This is required.";
  else if (values.email.length > MAX_EMAIL_LENGTH || !EMAIL_ADDRESS.test(values.email)) {
    errors.email = "Enter an email address, like name@example.com.";
  }
  if (!values.mission) errors.mission = "Agree to support the mission to become a member.";
  if (!values.conduct) errors.conduct = "Agree to the Code of Conduct to become a member.";
  return { values, errors };
}

interface Joined {
  /** Whether the chapter, which approves its members, has yet to. */
  awaitingApproval: boolean;
}

type Waiter = { waitUntil: (promise: Promise<unknown>) => void };

/** Names, membership, the mailing list and the chapter's admins: what joining does to an account. */
async function makeMember(ctx: Waiter, user: UserRow, values: JoinValues, chapter: ChapterRow | null) {
  const db = env.DB;
  // A public name they already chose stays; otherwise it starts as their name, as /join always made it.
  const displayName = (user.display_name || fullName(values.firstName, values.lastName)).slice(
    0,
    MAX_DISPLAY_NAME_LENGTH,
  );
  await setUserProfile(db, user.id, { firstName: values.firstName, lastName: values.lastName, displayName });
  const { awaitingApproval, news } = await joinAsMember(db, user.id, chapter);
  syncContactLater(ctx, env, user.id, { acceptsMarketing: values.news });
  if (chapter && news) {
    tellChapterAdminsLater(
      { env, waitUntil: (promise) => ctx.waitUntil(promise), chapterOrigin },
      { chapterId: chapter.id, memberId: user.id, change: news },
    );
  }
  return { awaitingApproval };
}

/** Joining signed in: the account is theirs by their session, so it is simply made a member. */
export function joinSignedIn(
  ctx: Waiter,
  user: UserRow,
  values: JoinValues,
  chapter: ChapterRow | null,
): Promise<Joined> {
  return makeMember(ctx, user, values, chapter);
}

/**
 * Joining signed out, by an address nobody has proven. An address with no account becomes a
 * member at once, with the names typed, and is mailed a link to sign in; its browser gets the
 * questionnaire's token, the one thing it may do as that account before then. An address that
 * already has an account changes nothing — whoever typed it may not be its owner — and is mailed
 * a link to sign in and finish joining there, signed in. A blocked address is told nothing and
 * sent nothing, as the sign-in form treats it.
 *
 * `surveyToken` is null for all but a new account.
 */
export async function joinSignedOut(
  ctx: Waiter,
  values: JoinValues,
  chapter: ChapterRow | null,
): Promise<Joined & { surveyToken: string | null }> {
  const db = env.DB;
  const quiet = { awaitingApproval: false, surveyToken: null };
  if (await isEmailBlocked(db, values.email)) return quiet;

  const mail = (returnPath: string) =>
    requestMagicLink(
      db,
      // A secret, which the generated types can't see (src/env.d.ts).
      env as typeof env & { RESEND_API_KEY: string },
      {
        email: values.email,
        purpose: "login",
        chapterId: null,
        returnSite: WEBSITE_SITE,
        returnPath,
        verifyUrlBase: `${accountsOrigin()}/api/auth/verify`,
      },
      {
        debugCapture: magicLinkCapture(
          db,
          env as { ENABLE_DEV_TENANT_HEADER?: string; DEPLOYMENT: string },
          "login",
        ),
      },
    );

  const user = await createUserIfNew(db, values.email);
  if (!user) {
    const query = chapter ? `?${new URLSearchParams({ chapter: chapter.slug })}` : "";
    await mail(`/join${query}`);
    return quiet;
  }

  const { awaitingApproval } = await makeMember(ctx, user, values, chapter);
  const surveyToken = generateToken();
  await startMemberSurvey(db, user.id, await hashToken(surveyToken));
  await mail("/members");
  return { awaitingApproval, surveyToken };
}

// Becoming a member, apart from its page (src/pages/join.astro): reading the sign-up form and
// making the member. See README.md, "Joining", for the steps and why each is as it is.

import { env } from "cloudflare:workers";
import { WEBSITE_SITE } from "@sortitionusa/accounts/auth/sso";
import { magicLinkCapture, requestMagicLink } from "@sortitionusa/accounts/auth/magicLink";
import { joinAsMember, joinPath, resumeJoinPath } from "@sortitionusa/accounts/accounts/join";
import { tellChapterAdminsLater } from "@sortitionusa/accounts/accounts/chapterNotice";
import {
  MAX_DISPLAY_NAME_LENGTH,
  MAX_NAME_PART_LENGTH,
  fullName,
} from "@sortitionusa/accounts/accounts/profile";
import { startJoin } from "@sortitionusa/accounts/db/joinProgress";
import { isEmailBlocked } from "@sortitionusa/accounts/db/revocations";
import { createUserIfNew, setUserProfile } from "@sortitionusa/accounts/db/users";
import type { ChapterRow, UserRow } from "@sortitionusa/accounts/db/types";
import { syncContactLater } from "@sortitionusa/accounts/squarespace/contacts";
import { accountsOrigin, accountUrl, chapterOrigin } from "./accounts";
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
  /** Whether this made them a member of the chapter, which they weren't before. */
  joinedChapter: boolean;
}

type Waiter = { waitUntil: (promise: Promise<unknown>) => void };

/**
 * Names, membership, the mailing list and the chapter's admins: what joining does to an account.
 * A first join is started, so it resumes until its questionnaire is answered or skipped; a member
 * joining a chapter is only offered it. News waits for an address nobody has `confirmed`: the
 * link mailed to it carries the choice.
 */
async function makeMember(
  ctx: Waiter,
  user: UserRow,
  values: JoinValues,
  chapter: ChapterRow | null,
  { confirmed, first }: { confirmed: boolean; first: boolean },
) {
  const db = env.DB;
  // A public name they already chose stays; otherwise it starts as their name, as /join always made it.
  const displayName = (user.display_name || fullName(values.firstName, values.lastName)).slice(
    0,
    MAX_DISPLAY_NAME_LENGTH,
  );
  await setUserProfile(db, user.id, { firstName: values.firstName, lastName: values.lastName, displayName });
  const { awaitingApproval, news } = await joinAsMember(db, user.id, chapter);
  if (first) await startJoin(db, user.id, chapter?.id ?? null);
  syncContactLater(ctx, env, user.id, { acceptsMarketing: confirmed && values.news });
  if (chapter && news) {
    tellChapterAdminsLater(
      { env, waitUntil: (promise) => ctx.waitUntil(promise), chapterOrigin, accountUrl: accountUrl() },
      { chapterId: chapter.id, memberId: user.id, change: news },
    );
  }
  return { awaitingApproval, joinedChapter: news?.kind === "signed-up" };
}

/**
 * Joining signed in: the account is theirs by their session, so it is simply made a member.
 * `member` is whether it was one already.
 */
export function joinSignedIn(
  ctx: Waiter,
  user: UserRow,
  values: JoinValues,
  chapter: ChapterRow | null,
  member: boolean,
): Promise<Joined> {
  return makeMember(ctx, user, values, chapter, { confirmed: true, first: !member });
}

/**
 * Joining signed out, by an address nobody has proven. An address with no account becomes a
 * member at once, with the names typed, and is mailed a link that confirms the address by signing
 * in, and carries on to the welcome; nothing after signing up is open to it until then, news
 * included: the link carries the choice, and following it consents. An address
 * that already has an account changes nothing — whoever typed it may not be its owner — and is
 * mailed a link to sign in and finish joining there, signed in. A blocked address is sent nothing,
 * as the sign-in form treats it. The page tells all three the same thing: check your email.
 */
export async function joinSignedOut(
  ctx: Waiter,
  values: JoinValues,
  chapter: ChapterRow | null,
): Promise<void> {
  const db = env.DB;
  if (await isEmailBlocked(db, values.email)) return;

  const mail = (returnPath: string, acceptsMarketing = false) =>
    requestMagicLink(
      db,
      // A secret, which the generated types can't see (src/env.d.ts).
      env as typeof env & { RESEND_API_KEY: string },
      {
        email: values.email,
        returnSite: WEBSITE_SITE,
        returnPath,
        acceptsMarketing,
        verifyUrlBase: `${accountsOrigin()}/api/auth/verify`,
      },
      {
        debugCapture: magicLinkCapture(db, env as { ENABLE_TEST_HOOKS?: string; DEPLOYMENT: string }),
      },
    );

  const user = await createUserIfNew(db, values.email);
  if (!user) {
    await mail(joinPath(chapter?.slug));
    return;
  }

  const { awaitingApproval } = await makeMember(ctx, user, values, chapter, {
    confirmed: false,
    first: true,
  });
  await mail(resumeJoinPath({ chapterSlug: chapter?.slug ?? null, awaitingApproval }), values.news);
}

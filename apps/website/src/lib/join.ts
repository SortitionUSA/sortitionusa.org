// Becoming a member, apart from its page (src/pages/join.astro): reading the sign-up form and
// making the member. See README.md, "Joining", for the steps and why each is as it is.

import { env } from "cloudflare:workers";
import { hostOnlyCookie, type Cookies } from "@sortitionusa/accounts/auth/cookieOptions";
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
import {
  MAX_CONTRIBUTION_OTHER,
  saveContribution,
  type Contribution,
} from "@sortitionusa/accounts/db/memberProgress";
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
  /** How they'll contribute: at least one way, from the form's "Contribution" question. */
  contribution: Contribution & { otherChosen: boolean };
}

export type JoinField = "firstName" | "lastName" | "email" | "mission" | "conduct" | "contribution";

/** The ways to contribute the form offers, by the value each checkbox sends. */
export const CONTRIBUTIONS = [
  {
    value: "volunteering",
    label: "I will contribute by volunteering (including serving on the board if selected)",
  },
  { value: "recruiting", label: "I will contribute by aiming to recruit 5 other people" },
  { value: "donating", label: "I will contribute with a donation" },
  { value: "other", label: "Other" },
] as const;

export { MAX_CONTRIBUTION_OTHER };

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
    contribution: readContribution(form),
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
  const { volunteering, recruiting, donating, otherChosen, other } = values.contribution;
  if (!volunteering && !recruiting && !donating && !otherChosen) {
    errors.contribution = "Choose at least one way you'll contribute.";
  } else if (otherChosen && !other) {
    errors.contribution = "Tell us how you'll contribute.";
  }
  return { values, errors };
}

function readContribution(form: FormData): JoinValues["contribution"] {
  const chosen = new Set(form.getAll("contribute").map(String));
  const otherChosen = chosen.has("other");
  return {
    volunteering: chosen.has("volunteering"),
    recruiting: chosen.has("recruiting"),
    donating: chosen.has("donating"),
    otherChosen,
    other: otherChosen ? formText(form, "contributeOther").slice(0, MAX_CONTRIBUTION_OTHER) || null : null,
  };
}

interface Joined {
  /** Whether the chapter, which approves its members, has yet to. */
  awaitingApproval: boolean;
  /** Whether this made them a member of the chapter, which they weren't before. */
  joinedChapter: boolean;
}

type Waiter = { waitUntil: (promise: Promise<unknown>) => void };

/**
 * Names, how they'll contribute, membership, the mailing list and the chapter's admins: what joining
 * does to an account.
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
  await saveContribution(db, user.id, values.contribution);
  const joined = await joinAndTell(ctx, user.id, chapter);
  if (first) await startJoin(db, user.id, chapter?.id ?? null);
  syncContactLater(ctx, env, user.id, { acceptsMarketing: confirmed && values.news });
  return joined;
}

/**
 * The membership itself, and word of it to the chapter's admins. All there is to a member joining
 * a chapter without the form: their names and their news stay as they are.
 */
export async function joinAndTell(ctx: Waiter, userId: string, chapter: ChapterRow | null): Promise<Joined> {
  const { awaitingApproval, news } = await joinAsMember(env.DB, userId, chapter);
  if (chapter && news) {
    tellChapterAdminsLater(
      { env, waitUntil: (promise) => ctx.waitUntil(promise), chapterOrigin, accountUrl: accountUrl() },
      { chapterId: chapter.id, memberId: userId, change: news },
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
 * The chapter someone signed out asked to join by "I’m already a member", kept while they log in.
 * A cookie rather than a word in the address they come back to, which anyone could write into a
 * link: following one must not join whoever is signed in to a chapter. It outlasts the emailed
 * link's 15 minutes.
 */
const JOINING_COOKIE = "__Host-joining_chapter";

export function rememberJoining(cookies: Cookies, chapter: ChapterRow): void {
  cookies.set(JOINING_COOKIE, chapter.slug, hostOnlyCookie({ path: "/", maxAgeSeconds: 30 * 60 }));
}

/** The slug remembered, if any, and forgets it: it is acted on once. */
export function takeJoining(cookies: Cookies): string | null {
  const slug = cookies.get(JOINING_COOKIE)?.value;
  if (!slug) return null;
  cookies.delete(JOINING_COOKIE, hostOnlyCookie({ path: "/" }));
  return slug;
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

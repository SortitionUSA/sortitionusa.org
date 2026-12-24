import type { UserRoleRow } from "@sortitionusa/accounts/db/types";
import { isNationalMember } from "@sortitionusa/accounts/rbac/authorize";
import { loginUrl } from "./accounts";

type Context = { locals: App.Locals; url: URL };

const redirect = (location: string) => new Response(null, { status: 302, headers: { Location: location } });

/** Somebody signed out goes to the accounts host to sign in, and comes back here. */
function sendToSignIn(context: Context): Response | null {
  if (context.locals.user) return null;
  const here = `${context.url.pathname}${context.url.search}`;
  return redirect(loginUrl(here));
}

/**
 * The door to an account page: a Response to return at once when the visitor may not have the
 * page, or null when they may. Nobody signed in is sent to sign in; somebody whose roles
 * `allowed` refuses is answered 403.
 */
export function refuseUnless(context: Context, allowed: (roles: UserRoleRow[]) => boolean): Response | null {
  return (
    sendToSignIn(context) ??
    (allowed(context.locals.roles) ? null : new Response("Forbidden", { status: 403 }))
  );
}

/** The query on /join that says which members' page sent the visitor there. */
export const MEMBERS_ONLY = "members-only";

export const CHAPTER_GUIDE = "/members/chapter-guide";

/**
 * The door to a members' page that the public is pointed to: anyone who isn't a member, signed in
 * or not, is sent to /join, which says the page is for members.
 */
export function sendToJoinUnlessMember(context: Context, page: string): Response | null {
  const { user, roles } = context.locals;
  if (user && isNationalMember(roles)) return null;
  return redirect(`/join?${new URLSearchParams({ [MEMBERS_ONLY]: page })}`);
}

/**
 * The door to a members' page: refuseUnless for a national member, except that someone signed in
 * who isn't one yet is sent to /join rather than refused.
 */
export function refuseUnlessMember(context: Context): Response | null {
  return sendToSignIn(context) ?? (isNationalMember(context.locals.roles) ? null : redirect("/join"));
}

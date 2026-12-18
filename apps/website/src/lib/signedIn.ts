import type { UserRoleRow } from "@sortitionusa/accounts/db/types";
import { isNationalMember } from "@sortitionusa/accounts/rbac/authorize";
import { loginUrl } from "./accounts";

/**
 * The door to an account page: a Response to return at once when the visitor may not have the
 * page, or null when they may. Nobody signed in goes to the accounts host to sign in, and comes
 * back here; somebody whose roles `allowed` refuses is answered 403.
 */
export function refuseUnless(
  context: { locals: App.Locals; url: URL },
  allowed: (roles: UserRoleRow[]) => boolean,
): Response | null {
  if (!context.locals.user) {
    const here = `${context.url.pathname}${context.url.search}`;
    return new Response(null, { status: 302, headers: { Location: loginUrl(here) } });
  }
  if (!allowed(context.locals.roles)) return new Response("Forbidden", { status: 403 });
  return null;
}

/**
 * The door to a members' page: refuseUnless for a national member, except that someone signed in
 * who isn't one yet is sent to /members, which says how to join, rather than refused.
 */
export function refuseUnlessMember(context: { locals: App.Locals; url: URL }): Response | null {
  const refused = refuseUnless(context, () => true);
  if (refused) return refused;
  if (isNationalMember(context.locals.roles)) return null;
  return new Response(null, { status: 302, headers: { Location: "/members" } });
}

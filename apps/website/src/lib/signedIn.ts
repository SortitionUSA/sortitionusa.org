import type { UserRoleRow } from "@sortitionusa/accounts/db/types";
import { isNationalMember } from "@sortitionusa/accounts/rbac/authorize";
import { loginUrl } from "./accounts";
import { LIBRARY_KINDS, type LibraryKind } from "./library";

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

/** The query on /join that says which members' page sent the visitor there, a key of MEMBERS_PAGES. */
export const MEMBERS_ONLY = "members-only";

interface MembersPage {
  href: string;
  /** Why /join is showing instead. */
  only: string;
  /** What joining lets them do: "Join to…". */
  to: string;
}

/** The members' pages the public is pointed to. */
const MEMBERS_PAGES = new Map<string, MembersPage>([
  [
    "chapter-guide",
    {
      href: "/members/chapter-guide",
      only: "The chapter start guide is for members only.",
      to: "open it",
    },
  ],
  ...LIBRARY_KINDS.map((kind): [string, MembersPage] => [
    `library-${kind}`,
    {
      href: `/members/library/suggest?kind=${kind}`,
      only: "Only members can suggest items for the library.",
      to: "suggest one",
    },
  ]),
]);

/** The members' page /join was reached from, by its address, if one sent the visitor there. */
export function membersPageFrom(url: URL): (MembersPage & { page: string }) | null {
  const page = url.searchParams.get(MEMBERS_ONLY) ?? "";
  const found = MEMBERS_PAGES.get(page);
  return found ? { ...found, page } : null;
}

/**
 * The door to a members' page that the public is pointed to: anyone who isn't a member, signed in
 * or not, is sent to /join, which says the page is for members.
 */
export function sendToJoinUnlessMember(
  context: Context,
  page: "chapter-guide" | `library-${LibraryKind}`,
): Response | null {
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

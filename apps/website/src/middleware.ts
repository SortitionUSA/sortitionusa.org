import { defineMiddleware } from "astro:middleware";
import { canonicalPath } from "@sortitionusa/accounts/tenant/paths";

/**
 * The pages someone is signed in on: the global admin, becoming a member, their account, the members' home,
 * volunteer page and chapter start guide, the invite page (which counts a member's invites), and the routes
 * that sign them in and out. Everything else on the site is public, mostly built ahead, and reads
 * no session — so it is left exactly as it was, and only these load one.
 */
function isAccountPath(path: string): boolean {
  return (
    path === "/join" ||
    path === "/account" ||
    path === "/members" ||
    path === "/members/volunteer" ||
    path === "/members/chapter-guide" ||
    path === "/invite" ||
    path === "/admin" ||
    path.startsWith("/admin/") ||
    path.startsWith("/api/auth/") ||
    path.startsWith("/_actions/")
  );
}

export const onRequest = defineMiddleware(async (context, next) => {
  context.locals.user = null;
  context.locals.roles = [];
  // A page built ahead is a file served as a static asset and never reaches the Worker; this
  // runs for it only at build time, with nothing to sign in to.
  if (context.isPrerendered) return next();

  // Canonicalized before matching, as chapters' gate is: /admin and /admin/ are one route to
  // Astro and two strings to a comparison.
  const path = canonicalPath(context.url.pathname);
  if (!isAccountPath(path)) return next();

  // Imported only here: it reads the Worker's bindings, which the build's Node prerender, which
  // runs this file too, has none of.
  const { accountRequest } = await import("./lib/accountRequest");
  return accountRequest(context, next, path);
});

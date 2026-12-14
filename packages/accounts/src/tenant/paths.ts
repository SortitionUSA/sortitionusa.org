/**
 * One request path, in the single spelling the routing rules reason about.
 *
 * Astro's `trailingSlash` default is "ignore", so every route compiles to
 * `^\/about\/?$` and nothing redirects between the two spellings: /about and
 * /about/ both render the same page. Any rule that matches a path against a
 * set therefore sees two paths where the router sees one, and gets the second
 * one wrong.
 *
 * Which way it is wrong depends on which way the rule points, and both
 * failures are live in this app's history:
 *
 *  - The members-only gate used to be an allowlist of public pages, so the
 *    unlisted spelling /about/ was *public* on a closed chapter.
 *  - It is now a denylist of anonymous pages, so the unlisted spelling
 *    /login/ would be *private*, and the gate would redirect a visitor to a
 *    /login it had itself closed.
 *  - The accounts host's rewrite table has the third version: /admin/ misses
 *    the table, falls through to the chapter route of the same name, and
 *    404s at a URL a global admin reasonably typed.
 *
 * So the canonicalizing belongs with the matching rather than with any one
 * rule, and every path-matching decision in apps/chapters' src/middleware.ts goes through
 * here first.
 */
export function canonicalPath(pathname: string): string {
  // "/" is the one path whose trailing slash is the whole of it.
  const stripped = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return stripped === "" ? "/" : stripped;
}

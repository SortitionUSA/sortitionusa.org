/**
 * One request path, in the single spelling the routing rules reason about.
 *
 * Astro's `trailingSlash` default is "ignore", so every route compiles to
 * `^\/about\/?$` and nothing redirects between the two spellings: /about and
 * /about/ both render the same page. Any rule that matches a path against a
 * set therefore sees two paths where the router sees one, and gets the second
 * one wrong.
 *
 * On the accounts host, /admin/ would miss the rewrite table, fall through to
 * the chapter route of the same name, and 404 at a URL a global admin
 * reasonably typed.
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

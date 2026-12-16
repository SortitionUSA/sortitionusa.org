/**
 * A backslash, or any C0 control or space — the characters the URL parser
 * removes or trims. Written as a scan rather than a regex literal because the
 * regex form is exactly what `no-control-regex` exists to catch, and silencing
 * that rule here would silence it for a real mistake later.
 */
function escapesOrigin(raw: string): boolean {
  if (raw.includes("\\")) return true;
  for (const character of raw) {
    const code = character.codePointAt(0) ?? 0;
    if (code <= 0x20 || code === 0x7f) return true;
  }
  return false;
}

/**
 * A path safe to redirect a browser to on a host we chose ourselves, or "/".
 *
 * Kept apart from ./urls.ts, which reads the environment, so this stays
 * importable without the Workers runtime — see tests/unit/alignment.spec.ts.
 *
 * The rejections are all ways a "path" reaches a different origin than the one
 * the caller resolved from the chapters table:
 *  - "//evil.example" is a protocol-relative URL, which browsers follow
 *    off-origin even though it looks like a path;
 *  - "https://evil.example" is the obvious one;
 *  - a backslash is normalized to a slash by browsers, so "/\evil.example"
 *    is the same trick;
 *  - so is any C0 control or space, because the URL parser mangles the string
 *    *before* it resolves it against a base: tab, CR and LF are removed
 *    outright, and leading/trailing C0 and space are trimmed. A path holding a
 *    tab therefore parses as the protocol-relative "//evil.example" and lands
 *    off-origin, despite starting with a single slash here. CR/LF would also
 *    split the Location header.
 *
 * That last case is why the check below is a range rather than a list of the
 * characters we can think of: enumeration already missed tab once, and the
 * parser mangles more than the three obvious ones. A legitimate path carries
 * them percent-encoded, and percent-encoded is not what the parser strips.
 *
 * Rejected input becomes "/" rather than an error: this runs on the happy path
 * of a login, and dumping a visitor at the chapter's home page is a better
 * failure than a 400.
 */
export function safeReturnPath(raw: string | null | undefined): string {
  if (!raw) return "/";
  if (raw.length > 512) return "/";
  if (!raw.startsWith("/")) return "/";
  if (raw.startsWith("//")) return "/";
  if (escapesOrigin(raw)) return "/";
  return raw;
}

/**
 * The scheme to build cross-tenant URLs with: https, except on a local root
 * domain under `.localhost` (`sortitionusa.localhost`, the dev servers', and
 * `sortitionusa-test.localhost`, the e2e suite's), where it is http. Either way, cookies can be unconditionally `Secure` and carry
 * `__Host-` / `__Secure-` prefixes (see auth/cookieOptions.ts): browsers count
 * `*.localhost` as a secure context and keep such cookies over http there —
 * Chrome and Firefox do; Safari doesn't, so local sign-in needs one of those.
 *
 * Read from the configured root domain rather than the incoming request,
 * because that request is not to be believed: with a static-assets binding in
 * front of the Worker, what reaches it has been through an internal hop and
 * arrives as `http://` even when the browser asked for https. Trusting it
 * would emit http:// redirects to a browser that came in over https, put
 * http:// links in login emails, and — worst — declare a `form-action` of
 * `http://*.<root>`, which would then block the login POST's own redirect to
 * the https tenant it targets. No deployment's root domain can be under
 * `.localhost`, which no DNS answers for.
 */
export function crossHostScheme(rootDomain: string): "https:" | "http:" {
  return rootDomain.toLowerCase().endsWith(".localhost") ? "http:" : "https:";
}

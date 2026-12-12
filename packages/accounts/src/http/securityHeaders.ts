/**
 * The Content-Security-Policy of every page apps/chapters and the main
 * website's account pages serve.
 *
 * Every directive here is enforceable because the app has nothing to grant an
 * exception to: no inline `<script>` (the one that existed passed its data
 * through a `data-` attribute instead — see apps/chapters'
 * apps/chapters' src/lib/richtext/editor.client.ts),
 * no inline event handlers, no third-party origin but the one chapter pages
 * frame (see frame-src below), and no `<style>` blocks in the served HTML
 * (`build.inlineStylesheets: "never"` keeps Astro's CSS in
 * files under /_astro/). So `script-src 'self'` is the real thing rather than
 * the usual 'unsafe-inline' that makes a policy decorative — an injected
 * `<script>` or `onerror=` doesn't execute.
 *
 * Nonces would buy nothing on top of this. A nonce exists to distinguish the
 * inline scripts you wrote from the ones an attacker injected; with zero
 * inline scripts there's nothing to distinguish, and Astro (7.2) has no nonce
 * plumbing anyway — its own CSP support emits build-time hashes in a <meta>
 * tag, which can't cover a script whose contents vary per request.
 *
 * `style-src-attr 'unsafe-inline'` is the one concession: the pages use
 * `style="..."` attributes and ProseMirror sets more at runtime, and no nonce
 * or hash can cover a style *attribute*. It's scoped to attributes so
 * `style-src` still refuses inline `<style>` elements, and style injection
 * without script injection is a defacement/exfil-by-CSS risk, not code
 * execution — the directive that matters for XSS is script-src.
 *
 * `astro dev` is the exception: Vite serves every stylesheet as an inline
 * <style> element, so under `style-src 'self'` a dev page renders unstyled.
 * DEV_STYLE_SOURCE admits them there alone. `import.meta.env.DEV` is replaced
 * at build time, so no build carries it — `npm run preview`, the e2e suite and
 * every deployed environment serve the policy as written, and the e2e suite is
 * still what catches an inline <style> creeping back in.
 *
 * frame-ancestors closes the two gaps `SameSite=Lax` alone leaves. Lax is what
 * currently keeps a framed page harmless — the session cookie isn't sent
 * cross-site, so an embedded copy of /admin renders logged-out — but that's a
 * side effect of a cookie attribute, not a framing decision: widening the
 * cookie to `SameSite=None` for any reason would silently make every
 * authenticated page clickjackable. Lax also treats sibling subdomains as
 * same-site, so it wouldn't stop one chapter's subdomain framing another's
 * admin; CSP `'self'` is per-origin and does stop that.
 *
 * The skins (packages/skins) name Google Fonts families, and a skin's
 * stylesheet imports them from Google: style-src admits that one stylesheet
 * host and font-src the one host it serves the files from. Neither can run
 * script, so script-src stays 'self' alone.
 *
 * frame-src names the one thing a chapter page embeds, when the caller passes
 * it: its own linked Google Calendar (apps/chapters'
 * apps/chapters' src/lib/events/googleCalendar.ts). Scoped to that exact host rather than
 * widened generally, the same way form-action is widened only to our own
 * hosts and no further.
 *
 * `script` is the one widening of script-src, and only the main website's
 * /join passes it: Cloudflare Turnstile, whose script and frame check that a
 * person, not a bot, is joining, since joining makes an account before any
 * address is proven. One exact host, on the one page a stranger's form makes
 * an account from; every other page keeps script-src 'self' alone.
 */
const DEV_STYLE_SOURCE = import.meta.env.DEV ? " 'unsafe-inline'" : "";

export interface SecurityHeaderSources {
  /** Our own other hosts, which a form here may answer with a redirect to. */
  formAction: string;
  /** Our own other hosts whose images a page here shows, if any. */
  images?: string;
  /** What a page here may frame, if anything. */
  frame?: string;
  /** Another origin a page's script may fetch from, if any. */
  connect?: string;
  /** Another origin a page may load script from, if any (see `script` above). */
  script?: string;
}

function contentSecurityPolicy(sources: SecurityHeaderSources): string {
  return [
    "default-src 'self'",
    `script-src 'self'${sources.script ? ` ${sources.script}` : ""}`,
    `style-src 'self' https://fonts.googleapis.com${DEV_STYLE_SOURCE}`,
    "style-src-attr 'unsafe-inline'",
    `img-src 'self'${sources.images ? ` ${sources.images}` : ""}`,
    "font-src 'self' https://fonts.gstatic.com",
    `connect-src 'self'${sources.connect ? ` ${sources.connect}` : ""}`,
    ...(sources.frame ? [`frame-src ${sources.frame}`] : []),
    "frame-ancestors 'self'",
    // A `<base>` injected into a page would silently repoint every relative
    // form action and link, including the login POST.
    "base-uri 'none'",
    "object-src 'none'",
    // Our own hosts as well as 'self', because logging in and out answer a
    // POST with a redirect to a sibling host.
    `form-action 'self' ${sources.formAction}`,
  ].join("; ");
}

function securityHeaders(sources: SecurityHeaderSources): Record<string, string> {
  return {
    "Content-Security-Policy": contentSecurityPolicy(sources),
    // Legacy companion for anything that predates frame-ancestors support.
    "X-Frame-Options": "SAMEORIGIN",
    // Uploads are served back from our own origin (apps/chapters' src/pages/media), so a file
    // whose bytes a browser might re-interpret as HTML must never be sniffed.
    // The media route sets this itself too; here it covers everything else.
    "X-Content-Type-Options": "nosniff",
    // Magic-link and handoff URLs carry live tokens. strict-origin keeps the
    // full URL from leaving the origin, while still sending an Origin on our
    // own POSTs — "no-referrer" makes browsers send `Origin: null`, which
    // Astro's checkOrigin then rejects.
    "Referrer-Policy": "strict-origin-when-cross-origin",
    // None of these are used anywhere in the app.
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
    // Severs window.opener for anything we open or that opens us, so a popup
    // can't navigate an authenticated tab.
    "Cross-Origin-Opener-Policy": "same-origin",
    // No Strict-Transport-Security here: it's set at the Cloudflare edge, which
    // covers the whole zone rather than just what this Worker answers.
  };
}

/**
 * Applies the app-wide security headers to every response.
 *
 * A route that sets a header itself owns it and is not downgraded here — see
 * ../auth/accountSwitch.ts, which sets a stricter policy of its own. Note
 * that this is per header, not per directive: a route that sets its own
 * `Content-Security-Policy` replaces the whole policy above, so it has to
 * restate everything it still wants.
 */
export function withSecurityHeaders(response: Response, sources: SecurityHeaderSources): Response {
  // Headers on responses this Worker didn't build itself (static assets
  // served via the ASSETS binding) are immutable in the Workers runtime, so
  // copy rather than mutate in place. Null-body statuses stay null-bodied.
  const headers = new Headers(response.headers);

  for (const [name, value] of Object.entries(securityHeaders(sources))) {
    if (!headers.has(name)) headers.set(name, value);
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

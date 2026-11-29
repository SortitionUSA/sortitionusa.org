import { escapeHtml } from "../richtext/render";
import { TOKENS } from "../../theme/tokens";
import { getBrandColor } from "../../theme/palette";

export interface AccountSwitchPrompt {
  /**
   * CSP source for our own tenants — see tenantCspSource(). Confirming can
   * answer with a redirect to a sibling host, which form-action applies to.
   */
  tenantCspSource: string;
  /** Endpoint whose POST handler completes the login. */
  action: string;
  /** The (still unconsumed) token, replayed as a hidden field. */
  token: string;
  /** Who the browser is signed in as right now, or null when it holds no
   * session — an unrecognized browser still has to confirm. */
  currentEmail: string | null;
  /** Who redeeming the token would sign in as. */
  incomingEmail: string;
  /** Where declining goes. */
  cancelPath: string;
  /**
   * Extra hidden fields to replay on the POST. Alignment uses it to carry the
   * page the visitor was originally heading for through the confirmation.
   */
  extraFields?: Record<string, string>;
  /**
   * The chapter's chapters.theme_accent_key, when this renders on a chapter
   * host. Omitted on the global host, which has no chapter to speak for.
   *
   * BaseLayout applies the accent by overriding --color-accent on <html>, and
   * this page never goes through BaseLayout — so without this it would show
   * the default blue mid-login on a chapter themed anything else.
   */
  accentKey?: string;
}

/**
 * The confirmation step that stands between an inbound login token and a
 * browser that hasn't been shown to belong to the account on that token.
 *
 * Both login endpoints are unauthenticated GETs carrying a bearer token, and
 * `security.checkOrigin` doesn't apply to GET — so the request proves only
 * that *someone* opened the URL, never that the person holding the browser is
 * the person who asked for the link. An attacker exploits exactly that gap by
 * requesting a link for their own account, not following it, and getting a
 * victim to open it (login CSRF). Requiring a click means a session is only
 * ever established with the visitor's knowledge, and it lands on a POST,
 * where origin checking does apply.
 *
 * Two audiences, so two readings: a signed-in browser is being asked to give
 * up its current account, while a signed-out or unfamiliar one is being asked
 * whether it wanted this link at all.
 *
 * Rendered as a standalone document rather than through BaseLayout because
 * these are API endpoints, not Astro pages; it deliberately pulls in no
 * scripts or external assets.
 */
export function accountSwitchPrompt(prompt: AccountSwitchPrompt): Response {
  // A <style> block, so TOKENS goes in directly — styleValue() is only needed
  // for style attributes, where the font stack's quotes would end the
  // attribute. getBrandColor falls back to the default for an unknown key,
  // the same resolution BaseLayout does.
  const accent = prompt.accentKey ? getBrandColor(prompt.accentKey).hex : TOKENS["--color-accent"];
  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="robots" content="noindex" />
    <title>Confirm sign-in</title>
    <style>
      body {
        margin: 0;
        background: ${TOKENS["--color-background"]};
        color: ${TOKENS["--color-text"]};
        font-family: ${TOKENS["--font-body"]};
        line-height: ${TOKENS["--line-height-body"]};
        -webkit-font-smoothing: antialiased;
      }
      main { max-width: 420px; margin: 0 auto; padding: ${TOKENS["--space-6"]} ${TOKENS["--space-3"]}; }
      h1 {
        color: ${TOKENS["--color-heading"]};
        font-family: ${TOKENS["--font-head"]};
        font-size: ${TOKENS["--font-size-h2"]};
        line-height: ${TOKENS["--line-height-heading"]};
        letter-spacing: ${TOKENS["--letter-spacing-heading"]};
      }
      .card {
        background: ${TOKENS["--color-surface"]};
        border: 1px solid ${TOKENS["--color-border"]};
        border-radius: ${TOKENS["--radius-lg"]};
        padding: ${TOKENS["--space-3"]};
      }
      .email { font-weight: 600; overflow-wrap: anywhere; }
      form { margin-top: ${TOKENS["--space-4"]}; }
      button {
        font: inherit;
        padding: 0.6rem 1.2rem;
        border: 0;
        border-radius: ${TOKENS["--radius"]};
        background: ${accent};
        color: ${TOKENS["--color-accent-contrast"]};
        cursor: pointer;
      }
      button:hover { background: ${TOKENS["--color-accent-hover"]}; }
      .cancel { display: inline-block; margin-top: ${TOKENS["--space-3"]}; color: ${accent}; }
    </style>
  </head>
  <body>
    <main>
      <h1>Confirm sign-in</h1>
      <div class="card">
        ${
          prompt.currentEmail === null
            ? `<p>
          This link signs you in as
          <span class="email">${escapeHtml(prompt.incomingEmail)}</span>.
        </p>`
            : `<p>
          You're currently signed in as
          <span class="email">${escapeHtml(prompt.currentEmail)}</span>.
        </p>
        <p>
          This link signs you in as
          <span class="email">${escapeHtml(prompt.incomingEmail)}</span> instead,
          and replaces your current session.
        </p>`
        }
      </div>
      <p>Only continue if you asked for this link yourself.</p>
      <form method="post" action="${escapeHtml(prompt.action)}">
        <input type="hidden" name="token" value="${escapeHtml(prompt.token)}" />
        ${Object.entries(prompt.extraFields ?? {})
          .map(
            ([name, value]) =>
              `<input type="hidden" name="${escapeHtml(name)}" value="${escapeHtml(value)}" />`,
          )
          .join("\n        ")}
        <button type="submit">Continue as ${escapeHtml(prompt.incomingEmail)}</button>
      </form>
      <a class="cancel" href="${escapeHtml(prompt.cancelPath)}">
        ${prompt.currentEmail === null ? "Cancel" : `Stay signed in as ${escapeHtml(prompt.currentEmail)}`}
      </a>
    </main>
  </body>
</html>
`;

  return new Response(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      // The URL holds a live token, so keep it out of caches and out of any
      // Referer that would leave this origin. Deliberately not "no-referrer":
      // that makes browsers send `Origin: null` on the confirmation POST,
      // which Astro's checkOrigin would then reject. The page loads no
      // subresources, and its only same-origin navigation is that POST back
      // to us, so nothing sees the token that doesn't already have it.
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "same-origin",
      // This page replaces the app-wide policy rather than adding to it
      // (src/middleware.ts applies its headers only where a route hasn't), so
      // it has to be complete. It's stricter in both directions that matter:
      // the whole control is a deliberate click, so a framed copy positioned
      // under a decoy button would defeat it and nobody — including us —
      // should be able to embed it; and the page runs no scripts and loads no
      // subresources at all, so everything but its own <style> is 'none'.
      // 'unsafe-inline' for that style block costs nothing with script-src
      // 'none' in force, and this page is built outside Astro's pipeline, so
      // it has no bundled stylesheet to point at.
      "Content-Security-Policy": [
        "default-src 'none'",
        "style-src 'unsafe-inline'",
        `form-action 'self' ${prompt.tenantCspSource}`,
        "frame-ancestors 'none'",
        "base-uri 'none'",
      ].join("; "),
      "X-Frame-Options": "DENY",
      "X-Robots-Tag": "noindex",
    },
  });
}

import { escapeHtml } from "../richtext/render";

export interface AccountSwitchPrompt {
  /** Endpoint whose POST handler completes the login. */
  action: string;
  /** The (still unconsumed) token, replayed as a hidden field. */
  token: string;
  /** Who the browser is signed in as right now. */
  currentEmail: string;
  /** Who redeeming the token would switch it to. */
  incomingEmail: string;
  /** Where "stay signed in" goes. */
  cancelPath: string;
}

/**
 * The confirmation step that stands between an inbound login token and an
 * already-signed-in browser.
 *
 * Both login endpoints are unauthenticated GETs carrying a bearer token, and
 * `security.checkOrigin` doesn't apply to GET — so a link an attacker minted
 * for their own account and got someone else to open would otherwise swap
 * that person's session silently, with the admin UI looking entirely normal
 * afterwards (login CSRF). Requiring a click means the swap can only happen
 * with the visitor's knowledge, and it lands on a POST, where origin checking
 * does apply.
 *
 * Rendered as a standalone document rather than through BaseLayout because
 * these are API endpoints, not Astro pages; it deliberately pulls in no
 * scripts or external assets.
 */
export function accountSwitchPrompt(prompt: AccountSwitchPrompt): Response {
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
        background: #ffffff;
        color: #1a1a1a;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
        line-height: 1.5;
      }
      main { max-width: 420px; margin: 0 auto; padding: 4rem 1rem; }
      h1 { font-size: 1.5rem; }
      .card {
        background: #f7f7f5;
        border: 1px solid #e2e2e0;
        border-radius: 4px;
        padding: 1rem;
      }
      .email { font-weight: 600; overflow-wrap: anywhere; }
      form { margin-top: 1.5rem; }
      button {
        font: inherit;
        padding: 0.6rem 1.2rem;
        border: 0;
        border-radius: 4px;
        background: #1f4e5f;
        color: #ffffff;
        cursor: pointer;
      }
      .cancel { display: inline-block; margin-top: 1rem; color: #1f4e5f; }
    </style>
  </head>
  <body>
    <main>
      <h1>Confirm sign-in</h1>
      <div class="card">
        <p>
          You're currently signed in as
          <span class="email">${escapeHtml(prompt.currentEmail)}</span>.
        </p>
        <p>
          This link signs you in as
          <span class="email">${escapeHtml(prompt.incomingEmail)}</span> instead
          and ends your current session.
        </p>
      </div>
      <p>Only continue if you opened this link yourself.</p>
      <form method="post" action="${escapeHtml(prompt.action)}">
        <input type="hidden" name="token" value="${escapeHtml(prompt.token)}" />
        <button type="submit">Continue as ${escapeHtml(prompt.incomingEmail)}</button>
      </form>
      <a class="cancel" href="${escapeHtml(prompt.cancelPath)}">
        Stay signed in as ${escapeHtml(prompt.currentEmail)}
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
      "X-Robots-Tag": "noindex",
    },
  });
}

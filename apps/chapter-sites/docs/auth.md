# Authentication and authorization

There are no passwords. Identity is an email address, proven by clicking a
link sent to it; everything else — sessions, cross-subdomain access, roles — is
built on top of that.

This document is deliberately explicit about _why_ each guard exists. Several
of them look removable until you know the attack they close.

## Identity and sessions

| Thing              | Lifetime            | Stored as                          |
| ------------------ | ------------------- | ---------------------------------- |
| Magic-link token   | 15 minutes, one use | SHA-256 in `magic_link_tokens`     |
| Session            | 30 days, sliding    | SHA-256 in `sessions`, host-scoped |
| SSO handoff token  | 60 seconds, one use | SHA-256 in `sso_handoff_tokens`    |
| Remembered browser | 400 days            | SHA-256 in `remembered_browsers`   |

Every token is 32 random bytes, base64url-encoded (`lib/auth/tokens.ts`). Only
its SHA-256 is ever persisted, so a database read never yields a usable
credential. Sessions refresh their expiry at most once a day, in `waitUntil`,
so the sliding window costs nothing on the request path.

**The session cookie is host-only** — no `Domain` attribute, and the session row
records the issuing host and is checked against it on every load. A session for
`dc.sortitionusa.org` is inert on `nyc.sortitionusa.org`. This is the pivot the
rest of the design hangs off: chapters do not share sessions, so a compromise or
a stray cookie on one chapter's subdomain is not access to another's.

## Logging in

1. `POST /api/auth/magic-link` with an email and a purpose (`login` or
   `signup`).
2. `requestMagicLink` normalizes the address and returns **quietly** — sending
   nothing — when the account doesn't exist (for `login`), when the address is
   throttled (3 unconsumed tokens in 15 minutes), or when Resend errors. The
   caller always renders the same "check your email" page, so the endpoint is
   not an account-existence or throttling oracle. A provider outage that 500'd
   here would become exactly that oracle, which is why the send error is
   swallowed and logged.
3. The user opens `GET /api/auth/verify?token=…`.
4. **The GET does not establish a session.** It renders a confirmation page and
   leaves the token unconsumed; the session is created by the POST from that
   page.

### Why the confirmation step exists

Redemption is a GET carrying a bearer token, and `security.checkOrigin` doesn't
apply to GET. So arriving with a valid token proves only that _someone_ got
this browser to open the URL — never that the visitor is the person the link
was mailed to. That gap is **login CSRF**: an attacker requests a link for
their _own_ account, doesn't follow it, and gets a victim to open it. The
victim's browser is now silently signed into the attacker's account, and
anything they do next happens in it.

Requiring a click means a session is only ever established with the visitor's
knowledge, and it lands on a POST, where origin checking does apply. The page
(`lib/auth/accountSwitch.ts`) reads two ways: a signed-in browser is being
asked to give up its current account, an unrecognized one is being asked
whether it wanted this link at all. It is rendered standalone with
`frame-ancestors 'none'` — the whole control is a deliberate click, so a framed
copy under a decoy button would defeat it.

### Why it's usually invisible

The click is skipped when the browser has already proven it belongs to the
account on the token — either it currently holds that account's session, or it
presents a **remembered-browser** cookie previously issued to that account.
Neither can be arranged by an attacker for a victim's browser, so skipping is
free, and returning users never see the prompt.

`establishSession()` writes the session and the remembered-browser marker
together, in one function, on purpose: the shortcut is only sound while "a
browser holding a session is remembered as that session's user" holds.
Splitting the two writes would leave that invariant one forgotten line away
from breaking. There is exactly one call site that creates sessions.

The remembered cookie holds an opaque random token, not a user id, and is
`httpOnly` — load-bearing rather than hygiene, since this value decides whether
a security prompt is shown. It is not a credential: presenting one only waives
a confirmation for a specific user's link, and redemption still needs that
user's token from that user's inbox.

## Signing up

A `signup` magic link carries a chapter id. On redemption the chapter must
still be active and accepting members, then either:

- `requires_approval = 0` → the user is granted the `member` role immediately, or
- `requires_approval = 1` → a row lands in `membership_requests` and the user is
  sent to `/signup/pending`. A chapter admin approves it from `/admin/roles`,
  which grants `member`.

## Crossing subdomains: the SSO handoff

A global admin managing `dc` shouldn't have to request a new magic link for
every chapter — but sessions are host-scoped by design, so there's no shared
cookie to lean on. Instead:

1. On the global site, `GET /api/handoff/<chapterId>` mints a 60-second,
   single-use token, sets a **nonce cookie**, and redirects to
   `https://<slug>.<root>/api/auth/sso?token=…`.
2. The chapter's `/api/auth/sso` requires both the token _and_ the matching
   nonce, then establishes a normal host-scoped session there.

The nonce is what stops the redirect URL from being a standalone bearer
credential. Without it, anyone who opened that URL would be logged in as the
minting user — so an attacker could mint a handoff for their own account and
hand the link to a victim, silently taking over their browser's session. Only
`sha256(nonce)` is stored, alongside the token.

The nonce cookie _does_ carry a `Domain` so the chapter subdomain can read what
the global subdomain set. That is not a back door into the no-shared-sessions
rule: it authenticates nothing on its own, is only ever compared against one
specific 60-second single-use token, is `httpOnly`, is path-scoped to
`/api/auth/sso`, and every subdomain that can read it is served by this same
Worker. Off the root domain (local dev, `*.workers.dev`) the attribute is
omitted, since a `Domain` the browser doesn't consider a parent of the current
host gets the whole cookie rejected.

There is **one cookie per target chapter** (`sso_handoff_nonce_<chapterId>`).
A global admin can easily have two jumps in flight — middle-clicking into two
chapters — and a single shared name would let the second mint overwrite the
first's nonce, dead-ending a perfectly live token.

Redemption also shows the confirmation page when the browser is currently
signed in as someone else, so even a same-browser handoff can't quietly swap
accounts.

## Roles and capabilities

Grants live in `user_roles`. A `NULL` `chapter_id` means a **global** grant;
otherwise the grant is scoped to that chapter.

Four roles, mapped to capabilities in `lib/rbac/capabilities.ts`:

| Role          | Chapter-scoped capabilities                                                                       |
| ------------- | ------------------------------------------------------------------------------------------------- |
| `admin`       | `chapter.roles.grant`, `chapter.events.manage`, `chapter.content.edit`, `chapter.settings.manage` |
| `coordinator` | `chapter.events.manage`                                                                           |
| `editor`      | `chapter.content.edit`, `chapter.settings.manage`                                                 |
| `member`      | none — membership itself, which is what members-only visibility checks                            |

Global `admin` additionally holds `global.chapters.manage` and
`global.roles.grant`, and short-circuits every chapter check: `can()` returns
true immediately for a global admin.

Three entry points, in `lib/rbac/authorize.ts` and `actions/_shared.ts`:

- `requireCapability(locals, cap)` — in page frontmatter. Returns a `Response`
  to return immediately, or `null` to proceed. It defaults the chapter to
  `locals.tenant`, because threading the id by hand and forgetting would
  silently drop every chapter-scoped grant and 403 the chapter's own admins.
- `requireChapterCapability(context, cap)` — in actions. Throws an
  `ActionError`, and returns the chapter row so the handler can't operate
  cross-tenant.
- `hasChapterAccess(roles, chapterId)` — "is this person in this chapter at
  all", used for members-only pages and media.

Admin navigation is derived from `ADMIN_NAV_CAPABILITIES`, so a section a user
can't use isn't linked — but the pages check for themselves regardless.

The first global admin cannot be created through the UI (there'd be nobody to
grant it), so the bootstrap workflow seeds one. See
[environments.md](environments.md).

## Framing and headers

Middleware sets the app-wide security headers on every response it produces,
each one only where the response didn't already set it — a route that sets a
header owns it and isn't downgraded. That's per header, not per directive: a
route setting its own `Content-Security-Policy` replaces the whole policy and
has to restate everything it still wants (`lib/auth/accountSwitch.ts` does).

| Header                       | Value                                                  |
| ---------------------------- | ------------------------------------------------------ |
| `Content-Security-Policy`    | see below                                              |
| `X-Frame-Options`            | `SAMEORIGIN` (legacy companion to `frame-ancestors`)   |
| `X-Content-Type-Options`     | `nosniff`                                              |
| `Referrer-Policy`            | `strict-origin-when-cross-origin`                      |
| `Permissions-Policy`         | camera, microphone, geolocation, payment, USB all `()` |
| `Cross-Origin-Opener-Policy` | `same-origin`                                          |

The CSP is `default-src 'self'` with `script-src 'self'` — no `'unsafe-inline'`,
no `'unsafe-eval'`, no nonces or hashes. That's affordable because the served
HTML contains **no inline `<script>` and no inline `<style>` element**, and
three things keep it that way:

- `build.inlineStylesheets: "never"` in `astro.config.mjs`, so Astro's CSS ends
  up in files under `/_astro/` instead of `<style>` blocks in the head.
- The per-chapter accent color rides on a `style` attribute on `<html>`
  (`layouts/BaseLayout.astro`), not a `<style>` block.
- The rich-text editor's stored document reaches the client on a `data-`
  attribute (`lib/richtext/editor.client.ts`) rather than through an
  `is:inline` script — which also keeps chapter-controlled JSON out of a script
  body, where a literal `</script>` would end the element early.

Nonces would add nothing here. A nonce exists to tell the inline scripts you
wrote apart from the ones an attacker injected; with no inline scripts at all
there's nothing to tell apart. (Astro 7 has no nonce support in any case — its
built-in CSP emits build-time hashes in a `<meta>` tag, which can't cover
markup that varies per request.)

The one concession is `style-src-attr 'unsafe-inline'`: pages use `style="..."`
attributes and ProseMirror sets more at runtime, and no nonce or hash can cover
a style _attribute_. It's scoped to attributes, so `style-src` still refuses
inline `<style>` elements. Style injection without script injection is a
defacement risk, not code execution.

`tests/e2e/security-headers.spec.ts` asserts the headers and then listens for
the browser's own `securitypolicyviolation` events across the app, because a
page that reintroduces an inline script or style still looks fine locally while
the browser blocks it in production.

`SameSite=Lax` alone is not a substitute. It happens to make a framed page
harmless today — the session cookie isn't sent cross-site, so an embedded
`/admin` renders logged out — but that's a side effect of a cookie attribute,
not a framing decision; widening the cookie to `SameSite=None` for any reason
would silently make every authenticated page clickjackable. Lax also treats
sibling subdomains as same-site, so it wouldn't stop one chapter framing
another's admin. CSP `'self'` is per-origin and does.

## Development and test hooks

Two dev-only affordances exist, both gated behind `ENABLE_DEV_TENANT_HEADER`,
which is set only by `wrangler dev --var` in the e2e run and the integration
test config — never in `wrangler.jsonc`, and therefore never in a deployed
Worker:

- `X-Dev-Chapter-Slug` overrides tenant resolution, so Playwright can exercise
  several chapters without DNS.
- Magic-link tokens are written to `dev_magic_link_debug` instead of being
  emailed, and read back via `GET /api/test/last-token`. That route 404s
  unconditionally when the flag is unset.

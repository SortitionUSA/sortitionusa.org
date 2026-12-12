# Authentication and authorization

There are no passwords. Identity is an email address, proven by clicking a
link sent to it; everything else — sessions, cross-subdomain access, roles — is
built on top of that.

This document is deliberately explicit about _why_ each guard exists. Several
of them look removable until you know the attack they close.

## Identity and sessions

| Thing              | Lifetime             | Stored as                             |
| ------------------ | -------------------- | ------------------------------------- |
| Magic-link token   | 15 minutes, one use  | SHA-256 in `magic_link_tokens`        |
| Session            | 30 days, sliding     | SHA-256 in `sessions`, host-scoped    |
| SSO handoff token  | 60 seconds, one use  | SHA-256 in `sso_handoff_tokens`       |
| Alignment ticket   | 180 seconds, one use | cookie only, never persisted          |
| Remembered browser | 400 days             | SHA-256 in `remembered_browsers`      |
| Wiki sign-in code  | 60 seconds, one use  | SHA-256 in `oidc_authorization_codes` |

Cookie names carry `__Host-` / `__Secure-` prefixes, which browsers enforce:
a `__Host-` cookie is refused unless it is `Secure`, `Path=/` and carries no
`Domain` — exactly the host-only invariant below, moved from "our code is
careful" to "the browser will not let us be careless". Three cookies settle
for `__Secure-`, for two different reasons: the alignment hint and the handoff
nonce carry a `Domain` to cross between tenants, and the alignment ticket is
path-scoped to `/api/auth/sso` — `__Host-` forbids the first and requires
`Path=/`, ruling out the second. The ticket is still host-only, but by our own
care rather than by the browser's enforcement.
The rules apply to _every_ `Set-Cookie` for that name, deletions included, so
clearing one goes through the same builder that set it
(`packages/accounts/src/auth/cookieOptions.ts`).

Every token is 32 random bytes, base64url-encoded (`packages/accounts/src/auth/tokens.ts`). Only
its SHA-256 is ever persisted, so a database read never yields a usable
credential. Sessions refresh their expiry at most once a day, in `waitUntil`,
so the sliding window costs nothing on the request path.

**The session cookie is host-only** — no `Domain` attribute, and the session row
records the issuing host and is checked against it on every load. A session for
`dc.sortitionusa.org` is inert on `nyc.sortitionusa.org`. This is the pivot the
rest of the design hangs off: chapters do not share sessions, so a compromise or
a stray cookie on one chapter's subdomain is not access to another's.

## Logging in

Every authentication interaction belongs to the accounts host. A chapter's
`/login` and `/signup` are redirects to `accounts.<root>/login?chapter=<slug>`
(carrying `return`, and any error), and the main website's account pages send
to `accounts.<root>/login?site=website&return=<path>`. The form posts there,
and the browser is handed back afterwards. `/api/auth/magic-link` and
`/api/auth/verify` 404 on a chapter host.

That makes the destination a query parameter rather than a Host header — the
one place tenancy isn't derived from the host. It is resolved immediately
(`lib/tenant/destination.ts`): a slug against the `chapters` table, and
`website` to the one origin the environment names. Only what it resolves to is
used after that, which is also what keeps the return leg from being an open
redirect: the origin is rebuilt from the row's own slug or the environment,
and the path goes through `safeReturnPath` (`lib/tenant/urls.ts`).

Where to come back to has to survive the email round trip — a link is often
opened on another device — so it is recorded on the token row, not in a
cookie: `return_chapter_id` (migration 0005) or `return_site` (0029) for the
site, and `return_path` for the page on it.

1. `POST /api/auth/magic-link` with an email and a purpose (`login` or
   `signup`), plus the destination (`chapter` or `site`) and `return` path
   when one started the flow.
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
5. That POST establishes the session on the accounts host, stamps the hint, and
   mints a handoff to the chapter or website the flow started from, returning
   to its page — one hop, where alignment would have made the same round trip
   a moment later. A sign-up is handed to the website's `/join` the same way,
   and so is a login for a chapter or the website by a member whose join is
   unfinished (below).

A login can also start on the accounts host itself and need to come back to a
page there: the wiki's sign-in request, below, sends a visitor who isn't
signed in to `/login?return=<path>`, with no destination, and the POST above
redirects to the path. Whichever site it names, the path is checked with
`safeReturnPath` when it is stored and again when it is followed, so the most
it can name is another page of ours.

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
(`packages/accounts/src/auth/accountSwitch.ts`) reads two ways: a signed-in browser is being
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

Joining is the main website's `/join` (its README, "Joining"), one form that
makes a member: first and last name, an address, and agreement to the mission
and the Code of Conduct. A chapter's `/signup` and the accounts host's
redirect there, carrying the chapter if it can be joined; a sign-up naming a
chapter that can't be joined is refused (404), never turned into a national
one.

- **Signed in**, the person's account is made a member.
- **Signed out**, nobody has proven the address, so no session is made from
  it. An address with no account (`createUserIfNew`, one `INSERT`, so no read
  can race it) is made a member with the names typed and mailed a `login` link
  back to `/join`'s welcome; until they follow it they are a member who
  isn't signed in anywhere. An address that already has an account changes
  nothing and is mailed a `login` link back to `/join`, to finish joining
  signed in. A blocked address is sent nothing, as the sign-in form treats it.
  Turnstile checks a person sent the form.

A first join is then **unfinished** (`join_progress`,
`packages/accounts/src/db/joinProgress.ts`) until the welcome's questionnaire
is answered or skipped. Verifying a login link for a chapter or the website
checks for one: it sends the browser to that welcome instead of where the
login was going, so a link that expired before it was followed loses nothing:
the next sign-in carries on. A login for a page on the accounts host, such as
the wiki's sign-in request, finishes what it started instead.

News chosen signed out is kept on the link `/join` mails
(`magic_link_tokens.accepts_marketing`, as a sign-up's is), and the email says
so: only following that link, which only the inbox's owner can, consents. A
later sign-in by another link gives no consent of its own.

Becoming a member grants a national `member` (below) and, for the chapter
carried along if it can still be joined
(`packages/accounts/src/accounts/join.ts`), either:

- `requires_approval = 0` → the chapter's `member` role too, or
- `requires_approval = 1` → a row in `membership_requests`; joining Sortition
  USA isn't the chapter's to approve, so they are a national member either
  way. A chapter admin approves it from `/members`, which grants `member`.

Magic links are issued by `packages/accounts/src/auth/magicLink.ts`, which
both apps call: chapters' `/api/auth/magic-link` for the sign-in form, the
website's `/join` for the links above. A `signup` link mailed before joining
moved to the website still redeems: it makes the account and signs it in, and
the accounts host's root sends someone signed in who isn't a member yet to
`/join`.

**The mailing list.** The Squarespace site's contacts are the mailing list, and
chapters keeps each person's contact up to date (`packages/accounts/src/squarespace/contacts.ts`),
after the response, so a Squarespace outage never holds up signing up or
joining:

- Joining makes the contact, named, with `acceptsMarketing` as the form's
  "Sign up for news and updates" box was left; so does confirming a `signup`
  link still in flight, with no names yet. Squarespace documents the names as required; they are sent empty on the strength of its own home-page form making contacts from an address alone, which no test against the real API has confirmed yet — a refusal shows in production's log. The contact's id is kept on `users.squarespace_contact_id`.
- An address Squarespace already has (409) — from the home page's form, say —
  is found with a search and adopted. Patching it sends only names chapters
  has, and consent only to give it, never to take back one given elsewhere.

A deployment reaches Squarespace when it has `SQUARESPACE_API_KEY`, and
otherwise talks to an in-memory mock of the Contacts API
(`packages/accounts/src/squarespace/mock.ts`) — production aside, which never falls back to the
mock. Setting the key: [environments.md](environments.md).

## Crossing subdomains: session alignment

Sessions are host-scoped by design, so a chapter has no way to read the accounts
host's session cookie. Every chapter nonetheless follows it, because **all
authentication happens on the accounts host** and each chapter aligns itself with
what happened there.

### The two stamps

| Cookie        | Scope                        | Written when                                     |
| ------------- | ---------------------------- | ------------------------------------------------ |
| `sso_hint`    | `Domain=<root>`, all tenants | a login or logout completes on the accounts host |
| `sso_aligned` | host-only, per chapter       | that chapter aligns — including a failed attempt |

Both hold a Unix timestamp. A chapter needs to align exactly when the accounts
host has had an auth event it hasn't reacted to yet, which is "the hint is
newer than my stamp" (`packages/accounts/src/auth/alignmentPolicy.ts`). Everything else falls
out of that comparison:

- A browser that has never authenticated carries no hint, so public pages and
  crawlers never leave the chapter.
- A logout stamps the hint rather than clearing it. An _absent_ hint is the one
  state that means "do nothing", so clearing it on logout would say the
  opposite of what happened — the reason the hint outlives the session it
  describes (400 days).
- A refused or failed alignment still moves the chapter's stamp, so it cannot
  loop.
- Two backstops cover what the stamps can't see: a session with no hint at all
  (evicted cookie) re-checks, and a chapter stamp older than the max alignment
  age re-checks anyway — hourly on a chapter's `/settings`, daily elsewhere. Without that,
  a global session that simply _expired_, with no logout to stamp, would leave
  chapter sessions alive indefinitely. Both backstops need a session to be at
  risk, so neither fires for a signed-out visitor: there is nothing to correct,
  and periodically bouncing every anonymous reader through the accounts host is
  exactly the cost the hint comparison exists to avoid.

Neither stamp is a credential, and neither is trusted for authority. Forging a
newer chapter stamp only suppresses alignment (you stay signed out); forging a
hint only provokes a bounce the accounts host answers with "nobody is signed in"
unless its own session cookie is present.

### The website's header

The main website shows a Login link to signed-out visitors and, to signed-in
ones, the member menu and the account menu, but it can't see the session: the
cookie is host-only to the accounts host. So it asks `/api/auth/status` there,
with credentials. The route answers only on the accounts host, with
`{"signedIn": false}` or `{"signedIn": true, "account": …}`: the person's own
address, public name and photo, which the account menu shows, as every other
site's header shows them, and whether they are a global admin, which adds the
menu's link to the admin area. It is never cached, and admits by CORS only
`WEBSITE_ORIGIN` (`websiteCors`), so no other page can read it. The cookie only
travels because the website and the accounts host are the same site; a branch
preview's website, on another site, always hears "no" and shows Login. Nothing on
the website is protected by the answer, which only fills the header.

### The round trip

`src/middleware.ts` bounces alignable requests — a top-level HTML GET, never a
POST, action, API or media request, because a redirect would discard them:

```
dc/settings  ──▶  accounts/api/auth/align?chapter=dc&return=/settings&ticket=…
                   ├── no session here      ──▶ dc/api/auth/sso?state=signed_out&…
                   ├── not allowed there    ──▶ dc/api/auth/sso?state=denied&…
                   └── otherwise mint       ──▶ dc/api/auth/sso?token=…
```

The chapter ends its session on either `state` answer and redeems the token on
the third, then stamps itself and continues to `return`.

`/api/auth/align` answers nothing off the accounts host — like `magic-link` and
`verify` it 404s on a chapter — and 404s again unless `?chapter=` names an
active chapter. That parameter is resolved against the `chapters` table and the
return origin rebuilt from the row's own slug, so the query string chooses
which of our tenants the browser goes back to and nothing beyond that.

`issueSsoHandoff` (for a chapter: global admin, or a role there) is what stands
between "visited a URL" and "has a session there". Alignment made that check
the whole cross-tenant boundary — before, a handoff began with a deliberate
click on a chapter the dashboard had already filtered.

### The main website

The website's account pages — the global admin under `/admin`, and `/join` —
sign in exactly as a chapter does, the website being a handoff destination of
its own: `site=website` where a chapter's round trip says `chapter=<slug>`, and
`target_site = 'website'` on the handoff row where a chapter's names
`target_chapter_id`. Any account may be handed to it; what each page then
allows is the page's own check (apps/website's `src/lib/signedIn.ts`). Its
session is host-only to the bare domain, in the same `sessions` table, so a
global logout ends it with every other.

A website page with nobody signed in sends the visitor to
`accounts/login?site=website&return=…`, which, for someone already signed in
there, aligns straight back. A handoff the website couldn't redeem comes back
with `error=invalid_handoff`, which the login shows rather than aligning again.
Both redeem a handoff with packages/accounts' `auth/handoffRoute.ts`, and align
with its `alignmentRedirect`. apps/website's `src/lib/accountRequest.ts` is its
half of the rest: only these pages load a
session, and every other page on the site stays as it was.

### What guards the round trip

- **The handoff nonce.** As before: a 60-second single-use token plus a cookie
  only the requesting browser has, so the redirect URL is never a standalone
  bearer credential. It carries a `Domain` so the chapter can read what the
  accounts host set — safe because it authenticates nothing alone, is `httpOnly`,
  is path-scoped to `/api/auth/sso`, and is only ever compared against one
  specific token's stored hash. It is keyed by that token's hash rather than by
  chapter, because with automatic alignment two tabs on the same chapter mint
  concurrently as a matter of course, and a shared name would let the second
  overwrite the first.
- **The alignment ticket.** The two `state` answers carry no token and end a
  session, so `/api/auth/sso?state=signed_out` would otherwise be a link that
  logs out whoever opens it. The chapter mints a ticket into a host-only
  `httpOnly` cookie before it leaves and only honours an answer that echoes it
  back. It lives 180 seconds and is spent by being read — the cookie is deleted
  on every comparison, match or not, so an answer can be acted on once.
  The token leg spends it too, when the redemption turns out to need the
  confirmation page below: the ticket is consumed by the prompt rather than by
  the POST it submits, because that POST is same-origin and already covered by
  `checkOrigin` and the nonce, and holding the ticket open across a page a
  person may sit on for minutes would only widen the window.
- **The confirmation page.** Alignment arrives unbidden, so "is this the same
  person?" can't only ask about a live session: a shared browser usually has
  none by the time the handoff lands. It also compares the chapter's
  remembered-browser marker, the same signal `/api/auth/verify` uses. Consenting
  on the accounts host to becoming someone else does not consent to replacing the
  session a chapter is still holding, so that confirmation is asked separately.

`GET /api/handoff/<chapterId>` still exists for the global admin's "Manage" link —
the same mint, started by a click instead of a comparison.

### Logging out

Logout is global: `POST /api/auth/logout` deletes **every** session row for the
user, on every host, then stamps. A chapter-scoped logout would be undone by
the next page load, which would align straight back into a session — so with
ambient alignment there is no such thing as logging out of one chapter.

Deleting the rows rather than only the cookie also makes it a real revocation:
every request revalidates against `sessions`, so the cookies left on other
subdomains stop working immediately rather than whenever those hosts are next
visited. `loadSession` clears each stale cookie when it next sees it.

The mutation happens on the chapter, on a POST that `checkOrigin` covers.
Sending the browser to the accounts host to _perform_ the logout would make it a
GET that ends a session — an `<img src>` away from logout CSRF. The hop to
`/api/auth/logged-out` afterwards only stamps the hint, which is idempotent.

The main website's static pages hold no session, so their Log out posts to the
accounts host's own `/api/auth/logout` first, from a script, as JSON, then
submits the website's own logout. A JSON POST from another origin is one
`checkOrigin` leaves to CORS, so the browser asks first (`OPTIONS`), and the
route says yes to `WEBSITE_ORIGIN` alone. The route also checks `Origin` itself
on every POST: its own host's or the website's, or none, which no browser
carrying someone's cookie sends.

The chapter stamps its _own_ alignment on the way out, before that hop. It has
just made itself agree with the logout it is about to record globally, so
without the stamp the hint would come back newer than it and the browser would
bounce to the accounts host to be told what it already did.

## Signing in to the wiki

The wiki (apps/wiki) has no accounts of its own to sign in to. Chapters is its
OpenID Connect provider, on the accounts host, and the wiki is that provider's
only client: a person signs in to the wiki by signing in here.

```
wiki ──▶ chapters/api/oidc/authorize?client_id=wiki&redirect_uri=…&code_challenge=…
           ├── not signed in            ──▶ /login?return=<this request>
           ├── no rights on the wiki    ──▶ wiki …?error=access_denied
           └── otherwise mint a code    ──▶ wiki …/Special:PluggableAuthLogin?code=…
wiki's server ──▶ POST chapters/api/oidc/token  (Basic auth, code, code_verifier)
           └── an ID token naming them and their wiki groups
chapters ──▶ POST wiki/rest.php/pluggableauth/v1/logout  (logout_token)   when access is taken away
           └── the wiki ends every session they have there
```

### Only the wiki

- **A fixed client list** (`packages/accounts/src/oidc/clients.ts`): one client, `wiki`, in an
  environment that names `WIKI_ORIGIN` and holds `WIKI_OIDC_CLIENT_SECRET`.
  There is no registration endpoint. The authorize endpoint checks the client
  and its redirect URI, compared exactly, before anything else, and answers a
  request that fails either with a 400 and no redirect: the URI is the part of
  the request an attacker would choose, and only one we listed is ever sent
  anything.
- **A client secret.** The token endpoint takes the secret by HTTP Basic,
  compared in constant time; without it a code is worth nothing.
- **PKCE, S256 only.** The wiki keeps a verifier and sends only its hash; a
  code is redeemable only with the verifier, so one taken in transit — from a
  log, a referrer, a browser history — cannot be spent.
- **Codes like every other token here:** stored as SHA-256, 60 seconds, one
  use, claimed by a conditional `UPDATE` that also requires the client and
  redirect URI it was issued for.

### What the wiki is told

The ID token is signed HS256 with the client's secret, so only the wiki can
check it and there is no key set to publish. It carries the person's id
(`sub`), email, and a name that is their public name (`displayNameOf`: their
`display_name`, else their leadership-page name) or `Member <id>` (`wikiNameOf`), never their address, because it signs their edits in the wiki's public history. Then
what they may do there, read through the capability table like any other
permission (`packages/accounts/src/oidc/wikiAccess.ts`):

| Capability               | Held by                                               | In the ID token                           |
| ------------------------ | ----------------------------------------------------- | ----------------------------------------- |
| `global.wiki.administer` | global `admin`                                        | `wiki_groups`: `sysop`, `interface-admin` |
| `global.wiki.edit`       | global `admin`, national `member`                     | `wiki_groups`: `editor`                   |
| `chapter.wiki.edit`      | a chapter's `admin` and `editor` (and global `admin`) | `wiki_chapters`: its slug                 |

The wiki makes a login's groups exactly `wiki_groups`, synced as it signs in.
So a change that takes a group away ends the person's wiki sessions there and
then, through back-channel logout (`packages/accounts/src/oidc/backchannelLogout.ts`): chapters
POSTs the wiki a logout token — an HS256 JWT signed like the ID token, typed
`logout+jwt`, naming them by `sub` — and the wiki's OpenID Connect extension
ends every session they have; their next sign-in comes back here for what
they have now, or is refused.

- **When.** Every revocation of one role goes through
  `revokeRoleEndingSessions`, which sends one only when the role revoked was
  holding up a wiki group; revoking a membership sends one for every account it
  revokes. Losing a chapter role changes only `wiki_chapters`, which the wiki
  doesn't sync until it has chapter sections, so it sends nothing, and nor
  does a chapter closing.
- **To whom.** Only someone who has signed in to the wiki
  (`oidc_client_sign_ins`), since the wiki answers a person it has never seen
  with an error. The token endpoint records the sign-in before it reads the
  roles, so a revocation landing mid-sign-in still finds them.
- **How reliably.** After the response, three tries in at most twenty seconds,
  for a wiki asleep or starting, retrying what failed to arrive, a 5xx, a 408
  or a 429. Past that it is given up, and the session lasts until it idles
  out: the wiki offers no "keep me logged in", so within the hour of its last
  use.

`wiki_chapters` waits for the wiki to have chapter sections. Someone who holds none of these is refused at the authorize
endpoint, and again at the token endpoint, which reads the roles afresh rather
than trusting the minute-old code: the wiki gives nothing to someone chapters
gives no rights there, so it lets no such person in.

The token response also carries an access token, because OAuth requires one.
It is random, stored nowhere and accepted nowhere: this provider protects no
resource to spend it on.

The return path rides on the emailed link, but the wiki's half of the request
— the state and PKCE verifier it checks the answer against — lives in the
session of the browser that started it. A link opened in another browser
signs that one in here and is then refused by the wiki; starting from the
wiki in that browser works at once, since it now has a session here.

### Why two endpoints are outside Astro

The token endpoint is a form POST from the wiki's server, with no `Origin`
header, which is exactly what `security.checkOrigin` refuses as a cross-site
form submission — and Astro offers no way to exempt one route. So it, and the
discovery document beside it, are answered by `src/worker.ts` before a request
reaches Astro, and the guard stays whole for everything else. Being outside
Astro, they get none of the middleware: `lib/oidc/provider.ts` reads the host
the same way and answers only the accounts host, and builds every response's
headers itself. The authorize endpoint is a GET a browser follows, so it is an
ordinary Astro route with the session.

## Roles and capabilities

Grants live in `user_roles`. A `NULL` `chapter_id` means a **global** grant;
otherwise the grant is scoped to that chapter.

Capabilities are deliberately narrow: one names one action, not one job. A
request that does several separable things is checked for all of them, which is
why the check helpers take either a single capability or a list — a list means
_and_, never _or_.

Four roles, mapped to capabilities in
`packages/accounts/src/rbac/capabilities.ts`:

| Role          | Chapter-scoped capabilities                                                                                                                                                                                                                                                                                                              |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `admin`       | everything below, plus `chapter.roles.view`, `chapter.roles.grant`, `chapter.roles.revoke`, `chapter.cochairs.assign`, `chapter.membership.requests.view`, `chapter.membership.requests.decide`, `chapter.emails.view`, `chapter.name.edit`                                                                                              |
| `coordinator` | `chapter.events.view`, `chapter.events.create`, `chapter.events.cancel`, `chapter.events.calendar.edit`, and `member`'s                                                                                                                                                                                                                  |
| `editor`      | `chapter.design.view`, `chapter.members.view`, `chapter.logo.edit`, `chapter.content.edit`, `chapter.links.edit`, `chapter.resources.edit`, `chapter.gallery.manage`, `chapter.theme.edit`, `chapter.membership.settings.edit`, `chapter.visibility.edit`, `chapter.timezone.edit`, `coordinator`'s, `chapter.wiki.edit`, and `member`'s |
| `member`      | `chapter.roster.view`, `chapter.calendar.subscribe`, `chapter.gallery.upload` — and membership itself, which is what members-only visibility checks                                                                                                                                                                                      |

### What no chapter role holds

`chapter.level.edit` and `chapter.location.edit` are the other way round from
everything above: chapter-scoped and asked about a particular chapter, but in
the global-admin row and in none of the four. A chapter's location is its place
on a map every chapter shares, where a state has one state chapter. A chapter's level is Sortition USA's
assessment of that chapter, so a chapter promoting itself to Leading would be
the concept defeating its own purpose.

What makes that a guarantee rather than a note on a form is that the admin
page asks the same check the action does. A reader holding it gets a
`<select>`; a reader without it gets the level as a badge and no control of any
kind — not a disabled one, which would still read as theirs. And because the
level is then absent from what that reader submits, `designChanges` skips the
field entirely rather than reading its absence as a change; were it not
skipped, every chapter admin saving a description would be 403'd by a control
they were never shown.

Nothing about this is a special case in the checks. Granting the capability to
the chapter `admin` role later is one line in `capabilities.ts`, and the form
starts offering the `<select>` with no edit of its own — what it renders is
decided by the check, not by who the reader is.

The admin row is the union of the other three plus the people capabilities.
`capabilities.ts` composes each row from named groups — one area of a
chapter's business each — so a role says which areas it covers, and a
capability added to an area reaches every role that holds it.

Two rules keep the list honest. **Every capability is checked somewhere** — one
nothing asks about reads as a guarantee and enforces nothing, while whatever
does gate that operation is the real permission under a name that claims less.
And **splitting a capability into narrower ones does not move an
authorization**: every role holding the name being split holds all the names
replacing it.

**Every capability is granted to some role**, and the compiler enforces it
(`NoUngrantedCapability` in `capabilities.ts`). An orphan is not a locked door
but a broken one: nothing grants it, so a page gated on it 403s every role
there is, including the global admin — whose grant is spelled out in the same
table rather than answered for ahead of it.

Reads are separated from writes, and from each other where they disclose
different things. The members' page is gated on `chapter.roster.view`; the
requests to join in its list are `chapter.membership.requests.view`, checked in
the page rather than folded into the gate so that a reader given one and not
the other sees the half they may see instead of a 403. The same holds for the
four readings of who belongs to a chapter: `chapter.roster.view` (who lets
themselves be listed, every member's), `chapter.members.view` (who is here),
`chapter.roles.view` (what they may do) and `chapter.emails.view` (the address
they never chose).

`chapter.emails.view` governs showing one member another member's email
address, in the members' page's list and its requests to join. It is separate from administering people
because an address is the one piece of identity a member never chose to
publish; that one role holds both is a fact about the role, not about the two
capabilities.

A reader without it sees the account name the member set (or a placeholder) and
never the address: the list's query doesn't return it. The one input that still
names an address is the form adding someone by email: it accepts one the
admin already knows rather than disclosing one, so there is nothing to gate.

A request that does two things is checked for both, and a request that does
two things only sometimes is checked for the second only when it does it:

- `roles.decideMembership` — settling a request needs
  `chapter.membership.requests.decide`. Approving one also grants the
  applicant the `member` role, so that branch additionally requires
  `chapter.roles.grant`; denying does not.
- `roles.setPositions` — the Members page's roles, saved together; each change
  gives one role and takes another, so it needs `chapter.roles.grant` and
  `chapter.roles.revoke`, and when either role is chair also
  `chapter.cochairs.assign`. Only the rows whose role changed are checked and
  written.
- `chapter.saveBasics` and the admin page's other sections — a section posts
  every field it has on every save, so requiring the union would make the
  widest of them the price of touching any. Instead
  each field names its own capability and is checked only when the submission
  changes that field. See **Change-scoped checks** below.

### Change-scoped checks

`packages/accounts/src/rbac/changes.ts` builds a `ChangeSet`: each entry is a field of the
update, the capability changing it needs, and the two values to compare.
Equal values are not a change — nothing is required, and nothing is written.
`lib/chapters/designChanges.ts` is the admin page's mapping, and it is the
whole of what its forms may touch: a field missing from it cannot be saved,
and a field with the wrong capability there is guarded by the wrong permission.

What makes it sound is that one record answers both questions. A field the
diff calls unchanged is not written either, so a comparison that errs in the
permissive direction skips the write it skipped the check for, rather than
writing something nobody was authorized for. Two consequences worth keeping:
never write a field that isn't in the set, and never widen a comparison
without asking what it would then let through. Anything with an effect rather
than a value — replacing the logo, whose key exists only once the
upload succeeds — is declared as an `effect`, and performed after the check.

The check is not something a handler remembers to call.
`defineChapterUpdateAction` takes the change set as a required argument,
checks every capability it names before the handler body runs, and hands the
authorized update to the handler the way `defineChapterAction` hands over the
authorized chapter. Reading the set open inside an action is an ESLint error,
so the values to write can only come from the far side of the check.

Its `requirement` argument is the floor: what it takes to reach the form at
all. For the admin page's that is `chapter.design.view` — a caller who may not
open the form is refused before any diff is computed. A save that changes
nothing needs nothing beyond the floor, which is an answer computed from a
diff and never an empty capability list handed to a check (`can` and the
`require*` helpers only accept non-empty requirements for exactly that
reason).

A **national member** is a global `member` grant: someone who belongs to
Sortition USA, through a chapter or not. Everyone who holds a role is one,
always — `grantRole` adds the national grant in the same batch as any other
grant, a chapter role or global admin, and it is the app's only SQL that writes
`user_roles`. Revoking a role leaves it: leaving a chapter, or the global
admins, isn't leaving Sortition USA. It holds `global.wiki.edit` and
nothing else, and in particular no chapter capability, since a global grant
answers chapter questions for every chapter; a national member is in no
chapter until they join one.

Global admins see national members at the main website's `/admin/people`,
newest first, filterable by role, chapter and team, and searchable by name —
and by address only for a reader holding
`global.members.emails.view`, since matching on an address they can't see
would disclose it. The page is gated on `global.members.view`, and the
address column and the revoke control on their own capabilities, so a reader
ever given one without the others sees the part they may see.

A chapter's own `/members` lists its people: everyone holding any role there,
chairs first, then by role, newest first. It is gated on `chapter.roster.view`,
every member's, who sees those who let themselves be listed
(`users.show_on_about`) and a count of the rest; `chapter.members.view` lists
everyone. It shows and searches addresses only with `chapter.emails.view`.

Someone is one thing in a chapter: a member, an editor, an admin or a chair,
each able to do what the one before can. A chair is an admin in one of the
chapter's two co-chair slots. Changing it (`setPositionStatements`) replaces
whatever they held in one batch, and an admin who isn't a global one can't stop
being an admin themselves. `coordinator` is shown where it is still held, and
no longer given.

Removing someone (`chapter.roles.revoke`) takes every role they hold in
the chapter, and any co-chair slot linked to them, and ends their wiki
sessions if that took a wiki group; their national membership stays, and an
admin can't remove themselves. Removing the chapter's last admin is allowed,
as the global admin's revoke is, with the dialog saying so.

A chapter's admins, and every global admin, are emailed when its people
change (`packages/accounts/src/accounts/chapterNotice.ts`), after the
response: someone joins it (signing up on `/join`, an approved request, or a
grant from the chapter's Members page or the global admin), asks to join it,
or is given a role beyond membership while already in it. Whoever made the
change and whoever it is about aren't emailed, and neither is an admin who
turned these off on `/account` (`users.notify_chapter_changes`, on by
default). What a grant did is read in the same batch that writes it
(`grantBatch`), so two grants at once can't both count as someone's
arrival. Without `RESEND_API_KEY` (locally) nothing is sent.

Revoking (`global.members.revoke`, `packages/accounts/src/accounts/revoke.ts`) is also a block.
It is recorded in `membership_revocations`, and while that record stands its
address can't sign up, log in, or be granted a role. The block matches the
address with any `+tag` removed and `googlemail.com` read as `gmail.com`
(`emailBlockKey`), so `name+a@gmail.com` and `name@googlemail.com` — one
inbox — are blocked together, and every account already sharing that key is
revoked with it. For each, in one batch: the national grant and every
chapter grant, any request still pending (an approval would grant a chapter
role, and with it the membership), and every session here. Each account's
wiki sessions end too, by back-channel logout (above).

The block is enforced where each way in is: `requestMagicLink` mails a blocked
address nothing, answering exactly as it does an unknown one so the form
discloses no block; `verifyMagicLink` refuses a link mailed before the block;
and `grantRole` — every grant's single path — throws `BlockedEmailError`,
which the action wrappers answer with its message. A revocation is refused
when any account it would block holds global admin, who would otherwise be
locked out still holding every chapter; that grant is the global roles page's
to take first. The page asks before it revokes, naming every account the block
covers, each chapter role lost and any chapter left without an admin.
Unblocking (`global.members.unblock`) marks the record lifted rather than
deleting it, and restores nothing: the address signs up again like anyone.

Global `admin` holds the global capabilities — `global.chapters.create`,
`global.chapters.remove`,
`global.chapters.reactivate`, `global.admins.grant`, `global.admins.revoke`,
`global.chapters.roles.grant`, `global.chapters.roles.revoke`,
`global.members.view`, `global.members.emails.view`, `global.members.revoke`,
`global.members.unblock`,
`global.wiki.edit`, `global.wiki.administer` — **and every chapter
capability**, written out
in `GLOBAL_ROLE_CAPABILITIES` rather than granted by exception. A global grant
is scoped to no chapter, which is what makes it global: `can` answers a
chapter-scoped question from it whatever chapter is being asked about.
Granting global admin is named apart from granting a role inside one chapter
because it hands over every chapter at once.

Nobody is exempt from the table, and that includes this account: it is the
only thing that decides, so a capability that should not follow from global
admin can be left out of that row — which an exception inside `can` gives no
way to say. The chapter half of the row is derived from the same groups the
chapter roles use, so a new capability reaches a global admin on its own;
withholding one is a deliberate edit, and forgetting one cannot lock the
account that administers every chapter out of all of them.

`hasChapterAccess` is the exception that remains, and it is a different
question — "is this person in this chapter at all", for members-only pages and
stored media, not "may they do this".

Three entry points, in `packages/accounts/src/rbac/authorize.ts` and `actions/_shared.ts`:

- `requireCapability(locals, requirement)` — in page frontmatter. Returns a `Response`
  to return immediately, or `null` to proceed. It defaults the chapter to
  `locals.tenant`, because threading the id by hand and forgetting would
  silently drop every chapter-scoped grant and 403 the chapter's own admins.
- `requireChapterCapability(context, requirement)` — in actions. Throws an
  `ActionError`, and returns the chapter row so the handler can't operate
  cross-tenant. `defineChapterUpdateAction` calls it for the floor and again
  for each capability the submission's changes earned.
- `hasChapterAccess(roles, chapterId)` — "is this person in this chapter at
  all", used for members-only pages and media (see
  [architecture.md](architecture.md#media) for the media placement split).

`hasChapterAdmin` is whether a reader has an admin page on a chapter: any one of
`CHAPTER_ADMIN_CAPABILITIES`. The page, its link in the header and the website's
Manage button all ask it, so none of them can offer a page that refuses.

The first global admin cannot be created through the UI (there'd be nobody to
grant it), so the bootstrap workflow seeds one. See
[environments.md](environments.md).

## Framing and headers

Middleware sets the app-wide security headers on every response it produces,
each one only where the response didn't already set it — a route that sets a
header owns it and isn't downgraded. That's per header, not per directive: a
route setting its own `Content-Security-Policy` replaces the whole policy and
has to restate everything it still wants (`packages/accounts/src/auth/accountSwitch.ts` does).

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
  (`layouts/document.ts`), not a `<style>` block.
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

`style-src` and `font-src` each admit one other host, because the skins name
Google Fonts families and a skin's stylesheet imports them:
`https://fonts.googleapis.com` for the stylesheet and `https://fonts.gstatic.com`
for the files. Neither can run script.

The rest of the policy is `img-src` and `connect-src` on `'self'` — with our own
other hosts added to `img-src` on the accounts host, whose login page shows the
logo of the chapter being logged in to —
`object-src 'none'`, `base-uri 'none'` — an injected `<base>` would silently
repoint every relative form action and link, the login POST included — and
`frame-ancestors 'self'` on every page (the account-switch page narrows its
own copy to `'none'`).

`frame-src` is the one directive naming a third-party origin:
`https://calendar.google.com`, because a chapter's events page embeds its
linked Google Calendar (`src/lib/events/googleCalendar.ts`). Scoped to that
exact host rather than opened generally, the same way `form-action` below is
widened only to this app's own tenants.

`form-action` is the one directive the cross-subdomain design forced open. It
is `'self'` plus a wildcard over this deployment's own tenants, e.g.
`https://*.sortitionusa.org`, because browsers apply `form-action` to the
_whole redirect chain_ a submission follows, not just its immediate target.
Signing in and signing out both answer a POST with a redirect to a sibling
host, so under a bare `'self'` the browser would block them as if the form had
targeted a third party. Widening it to our own tenants keeps the directive
doing its real work: a form injected into a page still cannot ship what the
visitor types to an origin we don't serve. `siblingOrigin` and
`tenantCspSource` in `lib/tenant/urls.ts` build both halves of this.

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

- `X-Dev-Chapter-Slug` overrides tenant resolution for a single-host dev
  server. The e2e suite no longer uses it — alignment is a cross-host flow, so
  the suite runs real hostnames instead (see [testing.md](testing.md)).
- Magic-link tokens are written to `dev_magic_link_debug` instead of being
  emailed, and read back via `GET /api/test/last-token`. That route 404s
  unconditionally when the flag is unset.

Without the flag, the local environment (`DEPLOYMENT` "local", the top level
of `wrangler.jsonc`, which nothing deploys) prints each link in the dev
server's output instead of emailing it. It also offers the testing banner's
"view as" switcher on a chapter's pages (`lib/auth/devViewAs.ts`): a
`dev_view_as` cookie the middleware reads, after alignment, to make the request
logged out or a member, editor or admin of that chapter alone — the real
account if one is signed in, else `dev-viewer@example.org`, created on first
use. It holds for actions too, so it does what that role can. Anywhere but the
local environment the cookie is ignored and the switcher isn't drawn.

On the main website, `astro dev` draws a button in the same banner for every
account in the local database, and Log out. The accounts host's
`/api/dev/users` lists them to the website's origin, and `/api/dev/login?as=`
signs in as one straight off a GET — login CSRF anywhere real — and hands the
browser back to the website page it came from. Both answer 404 anywhere but
the local environment, and on any host but the accounts host.

Nothing else varies by environment: the dev and test servers set the same
cookies, with the same names and attributes, that a deployment does — over
https, or on the dev servers' `sortitionusa.localhost`, over http, which
browsers treat as secure (`crossHostScheme`).

# Authentication and authorization

There are no passwords. Identity is an email address, proven by clicking a
link sent to it; sessions, cross-subdomain access and roles are built on top of
that.

This document says _why_ each guard exists. Several of them look removable
until you know the attack they close.

## Identity and sessions

| Thing              | Lifetime             | Stored as                             |
| ------------------ | -------------------- | ------------------------------------- |
| Magic-link token   | 15 minutes, one use  | SHA-256 in `magic_link_tokens`        |
| Session            | 30 days, sliding     | SHA-256 in `sessions`, host-scoped    |
| SSO handoff token  | 60 seconds, one use  | SHA-256 in `sso_handoff_tokens`       |
| Alignment ticket   | 180 seconds, one use | cookie only, never persisted          |
| Remembered browser | 400 days             | SHA-256 in `remembered_browsers`      |
| Wiki sign-in code  | 60 seconds, one use  | SHA-256 in `oidc_authorization_codes` |

Every token is 32 random bytes, base64url-encoded
(`packages/accounts/src/auth/tokens.ts`), and only its SHA-256 is persisted, so
a database read never yields a usable credential. Sessions refresh their expiry
at most once a day, in `waitUntil`, so the sliding window costs nothing on the
request path.

**The session cookie is host-only** — no `Domain` attribute, and the session row
records the issuing host and is checked against it on every load. A session for
`dc.sortitionusa.org` is inert on `nyc.sortitionusa.org`. The rest of the design
hangs off this: chapters do not share sessions, so a compromise or a stray
cookie on one chapter's subdomain is not access to another's.

Cookie names carry `__Host-` / `__Secure-` prefixes, which browsers enforce: a
`__Host-` cookie is refused unless it is `Secure`, `Path=/` and has no `Domain`
— the host-only invariant, enforced by the browser rather than by our care.
Three cookies are only `__Secure-`: the alignment hint and the handoff nonce
carry a `Domain` to cross between tenants, and the alignment ticket is
path-scoped to `/api/auth/sso`. The ticket is still host-only, by our own care.
The prefix rules apply to every `Set-Cookie` for a name, deletions included, so
each cookie is cleared through the builder that set it
(`packages/accounts/src/auth/cookieOptions.ts`).

## Logging in

All authentication happens on the accounts host. A chapter's `/login` redirects
to `accounts.<root>/login?chapter=<slug>` (carrying `return`, and any error),
and the main website's account pages send to
`accounts.<root>/login?site=website&return=<path>`. The form posts there, and
the browser is handed back afterwards. `/api/auth/magic-link` and
`/api/auth/verify` 404 on a chapter host.

That makes the destination a query parameter rather than a Host header — the
one place tenancy isn't derived from the host. It is resolved immediately
(`src/lib/tenant/destination.ts`): a slug against the `chapters` table, and
`website` to the one origin the environment names. Only what it resolves to is
used after that, which is what keeps the return leg from being an open
redirect: the origin is rebuilt from the row's own slug or the environment, and
the path goes through `safeReturnPath`, both when it is stored and when it is
followed, so the most it can name is another page of ours.

Where to come back to has to survive the email round trip — a link is often
opened on another device — so it is recorded on the token row, not in a
cookie: `return_chapter_id` or `return_site`, and `return_path`.

1. `POST /api/auth/magic-link` with an email, plus the destination (`chapter`
   or `site`) and `return` path when one started the flow. Every link is a
   sign-in, to an account there already is: an account is made only by
   joining, on the website's `/join`.
2. `requestMagicLink` normalizes the address and returns **quietly** — sending
   nothing — when the address is blocked, when no account has it, when it is
   throttled (3 unconsumed tokens in 15 minutes), or when Resend errors. The
   caller always renders the same "check your email" page, so the endpoint is
   not an account-existence, block or throttling oracle. A provider outage that
   500'd here would become exactly that oracle, which is why the send error is
   swallowed and logged.
3. The user opens `GET /api/auth/verify?token=…`.
4. **The GET does not establish a session.** It renders a confirmation page and
   leaves the token unconsumed; the session is created by the POST from that
   page (unless the browser is recognized; below).
5. Verifying establishes the session on the accounts host, stamps the hint, and
   mints a handoff to the chapter or website the flow started from, landing on
   its page in one hop rather than waiting for alignment to do the same round
   trip. A login for a chapter or the website by a member whose join is
   unfinished goes to `/join`'s welcome instead (below).

A login can also start on the accounts host and come back to a page there: the
wiki's sign-in request sends a visitor who isn't signed in to
`/login?return=<path>`, with no destination, and verifying redirects to the
path.

### Why the confirmation step exists

Redemption is a GET carrying a bearer token, and `security.checkOrigin` doesn't
apply to GET. So arriving with a valid token proves only that _someone_ got
this browser to open the URL — never that the visitor is the person the link
was mailed to. That gap is **login CSRF**: an attacker requests a link for
their _own_ account, doesn't follow it, and gets a victim to open it. The
victim's browser is now silently signed into the attacker's account, and
anything they do next happens in it.

Requiring a click means a session is only ever established with the visitor's
knowledge, on a POST, where origin checking does apply. The page
(`packages/accounts/src/auth/accountSwitch.ts`) reads two ways: a signed-in
browser is asked to give up its current account, an unrecognized one whether
it wanted this link at all. It is rendered standalone with
`frame-ancestors 'none'` — the whole control is a deliberate click, so a framed
copy under a decoy button would defeat it.

### Why it's usually invisible

The click is skipped when the browser has already proven it belongs to the
account on the token — it currently holds that account's session, or it
presents a **remembered-browser** cookie issued to that account. Neither can be
arranged by an attacker for a victim's browser, so skipping is free, and
returning users never see the prompt.

`establishSession()` writes the session and the remembered-browser marker
together, and is the only function that creates a session: the shortcut is only
sound while "a browser holding a session is remembered as that session's user"
holds, and splitting the two writes would leave that one forgotten line away
from breaking.

The remembered cookie holds an opaque random token, not a user id, and is
`httpOnly` — load-bearing rather than hygiene, since its value decides whether
a security prompt is shown. It is not a credential: it only waives a
confirmation for a specific user's link, and redemption still needs that
user's token from that user's inbox.

## Signing up

Joining is the main website's `/join` (its README, "Joining"), one form that
makes a member: first and last name, an address, and agreement to the mission
and the Code of Conduct. A chapter's `/signup` and the accounts host's redirect
there, carrying the chapter if it can be joined; one naming a chapter that
can't be joined is a 404, never a national sign-up in its place.

- **Signed in**, the person's account is made a member.
- **Signed out**, nobody has proven the address, so no session is made from
  it. An address with no account (`createUserIfNew`, one `INSERT`, so no read
  can race it) is made a member with the names typed and mailed a `login` link
  to `/join`'s welcome; until they follow it they are a member who isn't signed
  in anywhere. An address that already has an account changes nothing — whoever
  typed it may not own it — and is mailed a `login` link back to `/join`, to
  finish joining signed in. A blocked address is sent nothing. Turnstile checks
  a person sent the form.

Becoming a member (`packages/accounts/src/accounts/join.ts`) grants a national
`member` (below) and, for a chapter that can be joined:

- `requires_approval = 0` → the chapter's `member` role too, or
- `requires_approval = 1` → a row in `membership_requests`, which a chapter
  admin approves from `/members`. Joining Sortition USA isn't the chapter's to
  approve, so they are a national member either way.

Magic links are issued by `packages/accounts/src/auth/magicLink.ts`, which
both apps call: chapters' `/api/auth/magic-link` for the sign-in form, the
website's `/join` for the links above. A link's `purpose` is always `login`;
a `signup` row, which nothing makes, is never redeemed.

A first join is **unfinished** (`join_progress`,
`packages/accounts/src/db/joinProgress.ts`) until the welcome's questionnaire
is answered or skipped. Verifying a login link for a chapter or the website
checks for one and sends the browser to that welcome instead, so a link that
expired before it was followed loses nothing: the next sign-in carries on. A
login for a page on the accounts host, such as the wiki's sign-in request,
finishes what it started instead.

**The mailing list.** The Squarespace site's contacts are the mailing list.
Joining makes the person's contact, named
(`packages/accounts/src/squarespace/contacts.ts`), after the response, so a
Squarespace outage never holds up joining; its id is kept on
`users.squarespace_contact_id`. News consent signed in is the form's "Sign up
for news and updates" box. Signed out, it is kept on the mailed link
(`magic_link_tokens.accepts_marketing`), and the email says so: only following
that link, which only the inbox's owner can, consents; a later sign-in by
another link gives none. An address Squarespace already has (409) — from the
home page's form, say — is found and adopted; patching it sends only names we
have, and consent only to give it, never to take back one given elsewhere.

A deployment with `SQUARESPACE_API_KEY` reaches Squarespace; one without talks
to an in-memory mock (`packages/accounts/src/squarespace/mock.ts`), except
production, which syncs nobody and logs why. Setting the key:
[environments.md](environments.md).

## Crossing subdomains: session alignment

Sessions are host-scoped, so a chapter can't read the accounts host's session
cookie. Every chapter follows it anyway: all authentication happens on the
accounts host, and each chapter — and the main website — aligns itself with
what happened there (`packages/accounts/src/auth/alignment.ts`).

### The two stamps

| Cookie               | Scope                        | Written when                                     |
| -------------------- | ---------------------------- | ------------------------------------------------ |
| `__Secure-sso_hint`  | `Domain=<root>`, all tenants | a login or logout completes on the accounts host |
| `__Host-sso_aligned` | host-only, per site          | that site aligns — including a failed attempt    |

Both hold a Unix timestamp. A site needs to align exactly when the accounts host
has had an auth event it hasn't reacted to, which is "the hint is newer than my
stamp" (`packages/accounts/src/auth/alignmentPolicy.ts`). The rest follows:

- A browser that has never authenticated carries no hint, so public pages and
  crawlers never leave the chapter.
- A logout stamps the hint rather than clearing it. An _absent_ hint is the one
  state that means "do nothing", so clearing it on logout would say the
  opposite of what happened — which is why the hint outlives the session it
  describes (400 days).
- A refused or failed alignment still moves the site's stamp, so it cannot
  loop.
- Two backstops cover what the stamps can't see: a session with no hint at all
  (evicted cookie) re-checks, and a stamp older than the max alignment age
  re-checks anyway — hourly on a chapter's `/settings` and the website's
  `/admin`, daily elsewhere. Without that, a global session that simply
  _expired_, with no logout to stamp, would leave chapter sessions alive
  indefinitely. Both need a session at risk, so neither fires for a signed-out
  visitor: bouncing every anonymous reader through the accounts host is the
  cost the hint comparison exists to avoid.

Neither stamp is a credential. Forging a newer site stamp only suppresses
alignment (you stay signed out); forging a hint only provokes a bounce the
accounts host answers with "nobody is signed in" unless its own session cookie
is present.

### The website's header

The main website's header shows a Log in link to signed-out visitors and the
member menu and account menu to signed-in ones, but it can't see the session:
the cookie is host-only to the accounts host. So it asks `/api/auth/status`
there, with credentials. The route answers only on the accounts host, with
`{"signedIn": false}` or `{"signedIn": true, "account": …}` — the person's own
address, public name and photo, and whether they are a global admin, which adds
the menu's link to the admin area. It is never cached, and CORS admits only
`WEBSITE_ORIGIN` (`src/lib/auth/websiteCors.ts`), so no other page can read it.
The cookie only travels because the website and the accounts host are the same
site; a branch preview's website, on another site, always hears "no". Nothing
on the website is protected by the answer, which only fills the header.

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

`/api/auth/align` 404s off the accounts host, and again unless `?chapter=` names
an active chapter (or `?site=website`). The return origin is rebuilt from the
row's own slug, so the query string chooses which of our tenants the browser
goes back to and nothing beyond that.

`issueSsoHandoff` (`packages/accounts/src/auth/sso.ts`; for a chapter: global
admin, or a role there) is what stands between "visited a URL" and "has a
session there". Since any visit to any chapter's URL asks for a handoff, that
check is the whole cross-tenant boundary.

### The main website

The website's account pages — the global admin under `/admin`, `/join` and the
members' home `/members` — sign in as a chapter does, the website being a
handoff destination of its own: `site=website` where a chapter's round trip
says `chapter=<slug>`, and `target_site = 'website'` on the handoff row where a
chapter's names `target_chapter_id`. Any account may be handed to it; what each
page then allows is its own check (apps/website's `src/lib/signedIn.ts`). Its
session is host-only to the bare domain, in the same `sessions` table, so a
global logout ends it with every other. Only these pages load a session
(apps/website's `src/lib/accountRequest.ts`); every other page on the site reads
none.

A website page with nobody signed in sends the visitor to
`accounts/login?site=website&return=…`, which, for someone already signed in
there, aligns straight back. A handoff the website couldn't redeem comes back
with `error=invalid_handoff`, which the login page shows rather than aligning
again, so the two can't volley. Both sites redeem a handoff with
`packages/accounts/src/auth/handoffRoute.ts`, and align with
`alignmentRedirect`.

### What guards the round trip

- **The handoff nonce.** A 60-second single-use token plus a cookie only the
  requesting browser has, so the redirect URL is never a standalone bearer
  credential. The cookie carries a `Domain` so the chapter can read what the
  accounts host set — safe because it authenticates nothing alone, is
  `httpOnly`, is path-scoped to `/api/auth/sso`, and is only compared against
  one specific token's stored hash. Its name is keyed by that token's hash
  rather than by chapter, because two tabs on the same chapter routinely align
  at once, and a shared name would let the second overwrite the first.
- **The alignment ticket.** The two `state` answers carry no token and end a
  session, so `/api/auth/sso?state=signed_out` would otherwise be a link that
  logs out whoever opens it. The site mints a ticket into a host-only
  `httpOnly` cookie before it leaves and only honours an answer that echoes it
  back. It lives 180 seconds and is deleted on every comparison, match or not,
  so an answer can be acted on once. The token leg spends it too when the
  redemption needs the confirmation page below: the prompt consumes it rather
  than the POST it submits, because that POST is already covered by
  `checkOrigin` and the nonce, and holding the ticket open across a page a
  person may sit on for minutes would only widen the window.
- **The confirmation page.** Alignment arrives unbidden, so "is this the same
  person?" can't only ask about a live session: a shared browser usually has
  none by the time the handoff lands. It also compares the site's own
  remembered-browser marker, the signal `/api/auth/verify` uses. Consenting on
  the accounts host to becoming someone else does not consent to replacing the
  session a chapter still holds, so that is asked separately.

### Logging out

Logout is global: `POST /api/auth/logout` deletes **every** session row for the
user, on every host, then stamps. A chapter-scoped logout would be undone by
the next page load, which would align straight back into a session.

Deleting the rows rather than only the cookie makes it a real revocation:
every request revalidates against `sessions`, so cookies left on other
subdomains stop working immediately. `loadSession` clears each stale cookie
when it next sees it.

The mutation happens on the chapter, on a POST that `checkOrigin` covers.
Sending the browser to the accounts host to _perform_ the logout would make it a
GET that ends a session — an `<img src>` away from logout CSRF. The hop to
`/api/auth/logged-out` afterwards only stamps the hint, which is idempotent.
The chapter stamps its _own_ alignment before that hop: it has just made itself
agree with the logout, so without the stamp the hint would come back newer and
the browser would bounce to the accounts host to be told what it already did.

The main website's static pages hold no session, so their Log out first posts
to the accounts host's `/api/auth/logout` from a script, as JSON, then submits
the website's own logout. A JSON POST from another origin is one `checkOrigin`
leaves to CORS, so the browser asks first (`OPTIONS`), and the route says yes
to `WEBSITE_ORIGIN` alone. The route also checks `Origin` itself on every
POST: its own host's or the website's, or none, which no browser carrying
someone's cookie sends.

## Signing in to the wiki

The wiki (apps/wiki) has no accounts of its own. Chapters is its OpenID Connect
provider, on the accounts host, and the wiki is that provider's only client: a
person signs in to the wiki by signing in here.

```
wiki ──▶ accounts/api/oidc/authorize?client_id=wiki&redirect_uri=…&code_challenge=…
           ├── not signed in            ──▶ /login?return=<this request>
           ├── no rights on the wiki    ──▶ wiki …?error=access_denied
           └── otherwise mint a code    ──▶ wiki …/Special:PluggableAuthLogin?code=…
wiki's server ──▶ POST accounts/api/oidc/token  (Basic auth, code, code_verifier)
           └── an ID token naming them and their wiki groups
chapters ──▶ POST wiki/rest.php/pluggableauth/v1/logout  (logout_token)   when access is taken away
           └── the wiki ends every session they have there
```

### Only the wiki

- **A fixed client list** (`packages/accounts/src/oidc/clients.ts`): one
  client, `wiki`, in an environment that names `WIKI_ORIGIN` and holds
  `WIKI_OIDC_CLIENT_SECRET`. There is no registration endpoint. The authorize
  endpoint checks the client and its redirect URI, compared exactly, before
  anything else, and answers a request failing either with a 400 and no
  redirect: the URI is the part of the request an attacker would choose, and
  only one we listed is ever sent anything.
- **A client secret.** The token endpoint takes it by HTTP Basic, compared in
  constant time; without it a code is worth nothing.
- **PKCE, S256 only.** The wiki keeps a verifier and sends only its hash; a
  code is redeemable only with the verifier, so one taken in transit — from a
  log, a referrer, a browser history — cannot be spent.
- **Codes like every other token here:** stored as SHA-256, 60 seconds, one
  use, claimed by a conditional `UPDATE` that also requires the client and
  redirect URI it was issued for.

### What the wiki is told

The ID token is signed HS256 with the client's secret, so only the wiki can
check it and there is no key set to publish. It carries the person's id
(`sub`), email, and a name (`wikiNameOf`): their public name (`displayNameOf`:
their `display_name`, else their leadership-page name) or `Member <id>`, never
their address, because it signs their edits in the wiki's public history. Then
what they may do there, read through the capability table like any other
permission (`packages/accounts/src/oidc/wikiAccess.ts`):

| Capability               | Held by                                               | In the ID token                           |
| ------------------------ | ----------------------------------------------------- | ----------------------------------------- |
| `global.wiki.administer` | global `admin`                                        | `wiki_groups`: `sysop`, `interface-admin` |
| `global.wiki.edit`       | global `admin`, national `member`                     | `wiki_groups`: `editor`                   |
| `chapter.wiki.edit`      | a chapter's `admin` and `editor` (and global `admin`) | `wiki_chapters`: its slug                 |

`wiki_chapters` waits for the wiki to have chapter sections; the wiki syncs
only `wiki_groups`. Someone who holds none of these is refused at the authorize
endpoint, and again at the token endpoint, which reads the roles afresh rather
than trusting the minute-old code.

The wiki makes a login's groups exactly `wiki_groups`, as it signs in. So a
change that takes a group away ends the person's wiki sessions through
back-channel logout (`packages/accounts/src/oidc/backchannelLogout.ts`):
chapters POSTs the wiki a logout token — an HS256 JWT signed like the ID token,
typed `logout+jwt`, naming them by `sub` — and the wiki ends every session they
have; their next sign-in comes back here for what they have now, or is refused.

- **When.** Every role change — `revokeRoleEndingSessions`,
  `removeFromChapterEndingSessions`, `setPositionEndingSessions` — sends one
  only when it took away a wiki group; revoking a membership sends one for
  every account it revokes. Losing a chapter role changes only
  `wiki_chapters`, so it sends nothing, and nor does a chapter closing.
- **To whom.** Only someone who has signed in to the wiki
  (`oidc_client_sign_ins`), since the wiki answers a person it has never seen
  with an error. The token endpoint records the sign-in before it reads the
  roles, so a revocation landing mid-sign-in still finds them.
- **How reliably.** After the response, three tries in at most twenty seconds
  (`packages/accounts/src/http/retry.ts`), retrying a failure to arrive, a 5xx,
  a 408 or a 429. Past that it is given up, and the session lasts until it idles
  out: the wiki offers no "keep me logged in", so within the hour of its last
  use.

The token response also carries an access token, because OAuth requires one.
It is random, stored nowhere and accepted nowhere: this provider protects no
resource to spend it on.

The return path rides on the emailed link, but the wiki's half of the request
— the state and PKCE verifier it checks the answer against — lives in the
session of the browser that started it. A link opened in another browser signs
that one in here and is then refused by the wiki; starting from the wiki in
that browser works at once, since it now has a session here.

### Why two endpoints are outside Astro

The token endpoint is a form POST from the wiki's server, with no `Origin`
header, which is exactly what `security.checkOrigin` refuses as a cross-site
form submission — and Astro offers no way to exempt one route. So it, and the
discovery document beside it, are answered by `src/worker.ts` before a request
reaches Astro, and the guard stays whole for everything else. Being outside
Astro, they get none of the middleware: `src/lib/oidc/provider.ts` reads the
host itself, answers only the accounts host, and builds every response's
headers. The authorize endpoint is a GET a browser follows, so it is an
ordinary Astro route with the session.

## Roles and capabilities

Grants live in `user_roles`. A `NULL` `chapter_id` means a **global** grant;
otherwise the grant is scoped to that chapter.

Capabilities are narrow: one names one action, not one job. A request that does
several separable things is checked for all of them, which is why the check
helpers take a single capability or a list — a list means _and_, never _or_.

Four chapter roles, mapped to capabilities in
`packages/accounts/src/rbac/capabilities.ts`. Each row is composed from named
groups — one area of a chapter's business each — so a capability added to an
area reaches every role that holds it.

| Role          | Chapter-scoped capabilities                                                                                                                                                                                                                                                                                                              |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `admin`       | everything below, plus `chapter.roles.view`, `chapter.roles.grant`, `chapter.roles.revoke`, `chapter.cochairs.assign`, `chapter.membership.requests.view`, `chapter.membership.requests.decide`, `chapter.emails.view`, `chapter.name.edit`                                                                                              |
| `coordinator` | `chapter.events.view`, `chapter.events.create`, `chapter.events.cancel`, `chapter.events.calendar.edit`, and `member`'s                                                                                                                                                                                                                  |
| `editor`      | `chapter.design.view`, `chapter.members.view`, `chapter.logo.edit`, `chapter.content.edit`, `chapter.links.edit`, `chapter.resources.edit`, `chapter.gallery.manage`, `chapter.theme.edit`, `chapter.membership.settings.edit`, `chapter.visibility.edit`, `chapter.timezone.edit`, `coordinator`'s, `chapter.wiki.edit`, and `member`'s |
| `member`      | `chapter.roster.view`, `chapter.calendar.subscribe`, `chapter.gallery.upload` — and membership itself, which is what members-only visibility checks                                                                                                                                                                                      |

`coordinator` is no longer given (`roles.setPositions` refuses it) and is shown
only where it is still held.

Global `admin` holds the global capabilities — `global.chapters.create`,
`global.chapters.remove`, `global.chapters.reactivate`,
`global.chapters.import`, `global.admins.grant`, `global.admins.revoke`,
`global.chapters.roles.grant`, `global.chapters.roles.revoke`,
`global.members.view`, `global.members.emails.view`, `global.members.revoke`,
`global.members.unblock`, `global.teams.describe`, `global.wiki.edit`,
`global.wiki.administer` — **and every chapter capability**, written out in
`GLOBAL_ROLE_CAPABILITIES` rather than granted by exception. A global grant is
scoped to no chapter, which is what makes it global: `can` answers a
chapter-scoped question from it whatever chapter is asked about. Granting
global admin is named apart from granting a role in one chapter because it
hands over every chapter at once.

Nobody is exempt from the table, this account included: the table is the only
thing that decides, so a capability that should not follow from global admin
can be left out of its row — which an exception inside `can` gives no way to
say. The chapter half of the row is derived from the same groups the chapter
roles use, so a new capability reaches a global admin on its own, and
forgetting one cannot lock the account that administers every chapter out of
all of them.

Three rules keep the list honest:

- **Every capability is checked somewhere.** One nothing asks about reads as a
  guarantee and enforces nothing, while whatever does gate that operation is
  the real permission under a name that claims less.
- **Every capability is granted to some role**, and the compiler enforces it
  (`NoUngrantedCapability`). An orphan is not a locked door but a broken one: a
  page gated on it 403s every role there is, the global admin included.
- **Splitting a capability does not move an authorization**: every role
  holding the name being split holds all the names replacing it.

### What no chapter role holds

`chapter.level.edit` and `chapter.location.edit` are chapter-scoped and asked
about a particular chapter, but held only by global admin. A chapter's
location is its place on a map every chapter shares, where a state has one
state chapter; its level is Sortition USA's assessment of it, so a chapter
promoting itself to Leading would defeat the concept's purpose.

What makes that a guarantee rather than a note on a form is that `/settings`
asks the same check the action does. A reader holding it gets a `<select>`; a
reader without it gets the level as a badge and no control — not a disabled
one, which would still read as theirs. The level is then absent from what that
reader submits, and `designChanges` skips an absent field rather than reading
it as a change; otherwise every chapter admin saving a description would be
403'd by a control they were never shown. Granting either capability to the
chapter `admin` role later is one line in `capabilities.ts`, and the form
follows, because what it renders is decided by the check.

### Reading a chapter's people

Reads are separated from writes, and from each other where they disclose
different things. Four readings of who belongs to a chapter, least disclosing
first: `chapter.roster.view` (who lets themselves be listed,
`users.show_on_about`; every member's), `chapter.members.view` (everyone
here), `chapter.roles.view` (what they may do) and `chapter.emails.view` (the
address they never chose to publish — separate from administering people for
that reason; that one role holds both is a fact about the role).

A chapter's `/members` is gated on `chapter.roster.view` and lists everyone
holding a role there, chairs first, then by role, newest first: the listed
ones and a count of the rest, or everyone with `chapter.members.view`. It shows
and searches addresses only with `chapter.emails.view`; without it, a reader
sees the account's public name or a placeholder, and the list's query doesn't
return the address. Its requests to join are `chapter.membership.requests.view`,
checked in the page rather than folded into the gate, so a reader given one and
not the other sees the half they may see instead of a 403. The form adding
someone by email accepts an address the admin already knows rather than
disclosing one, so there is nothing to gate.

### Changing a chapter's people

A request that does two things only sometimes is checked for the second only
when it does it:

- `roles.decideMembership` — settling a request needs
  `chapter.membership.requests.decide`. Approving also grants the applicant
  `member`, so that branch additionally requires `chapter.roles.grant`; denying
  does not.
- `roles.setPositions` — the Members page's roles, saved together. Someone is
  one thing in a chapter: a member, an editor, an admin or a chair (an admin in
  one of the chapter's two co-chair slots). Each change gives one role and
  takes another, so it needs `chapter.roles.grant` and `chapter.roles.revoke`,
  and `chapter.cochairs.assign` when either side is a chair. Only rows whose
  role changed are written, each in one batch (`setPositionStatements`), and an
  admin who isn't a global one can't stop being an admin themselves.
- `roles.removeMember` (`chapter.roles.revoke`) takes every role they hold in
  the chapter and any co-chair slot linked to them; their national membership
  stays, and an admin can't remove themselves. Removing the chapter's last
  admin is allowed, with the dialog saying so.

A chapter's admins, and every global admin, are emailed when its people change
(`packages/accounts/src/accounts/chapterNotice.ts`), after the response:
someone joins it (on `/join`, by an approved request, or by a grant), asks to
join it, or is given a role beyond membership. Whoever made the change and
whoever it is about aren't emailed, and neither is an admin who turned these
off on `/account` (`users.notify_chapter_changes`, on by default). What a grant
did is read in the same batch that writes it (`grantBatch`), so two grants at
once can't both count as someone's arrival. Without `RESEND_API_KEY` (locally)
nothing is sent.

### Change-scoped checks

`chapter.saveBasics` and `/settings`' other sections post every field they
have on every save, so requiring the union would make the widest capability the
price of touching any. Instead each field names its own capability and is
checked only when the submission changes it.

`packages/accounts/src/rbac/changes.ts` builds a `ChangeSet`: each entry is a
field of the update, the capability changing it needs, and the two values to
compare. Equal values are not a change — nothing is required, and nothing is
written. `src/lib/chapters/designChanges.ts` is `/settings`' mapping, and the
whole of what its forms may touch: a field missing from it cannot be saved, and
a field with the wrong capability there is guarded by the wrong permission.

What makes it sound is that one record answers both questions. A field the
diff calls unchanged is not written either, so a comparison that errs in the
permissive direction skips the write it skipped the check for, rather than
writing something nobody was authorized for. So never write a field that isn't
in the set, and never widen a comparison without asking what it would then let
through. Anything with an effect rather than a value — replacing the logo,
whose key exists only once the upload succeeds — is declared as an `effect`,
and performed after the check.

The check is not something a handler remembers to call.
`defineChapterUpdateAction` takes the change set as a required argument, checks
every capability it names before the handler body runs, and hands the
authorized update to the handler. Reading the set open inside an action is an
ESLint error, so the values to write can only come from the far side of the
check.

Its `requirement` argument is the floor: what it takes to reach the form at
all — `chapter.design.view` for `/settings`. A save that changes nothing needs
nothing beyond the floor, which is an answer computed from a diff and never an
empty capability list handed to a check (`can` and the `require*` helpers only
accept non-empty requirements for exactly that reason: `[].every(...)` is
true).

### National members

A **national member** is a global `member` grant: someone who belongs to
Sortition USA, through a chapter or not. Everyone who holds a role is one —
`grantRole`, the only SQL that writes `user_roles`, adds the national grant in
the same batch as any chapter role or global admin. Revoking a role leaves it:
leaving a chapter, or the global admins, isn't leaving Sortition USA. It holds
`global.wiki.edit` and nothing else — no chapter capability, since a global
grant answers chapter questions for every chapter; a national member is in no
chapter until they join one.

Global admins see national members at the main website's `/admin/people`,
newest first, filterable by role, chapter and team, and searchable by name —
and by address only for a reader holding `global.members.emails.view`, since
matching on an address they can't see would disclose it. The page is gated on
`global.members.view`, and the address column and the revoke and unblock
controls on their own capabilities.

Revoking (`global.members.revoke`, `packages/accounts/src/accounts/revoke.ts`)
is also a block, recorded in `membership_revocations`: while it stands, its
address can't sign up, log in, or be granted a role. The block matches the
address with any `+tag` removed and `googlemail.com` read as `gmail.com`
(`emailBlockKey`), so `name+a@gmail.com` and `name@googlemail.com` — one inbox
— are blocked together, and every account already sharing that key is revoked
with it. For each, in one batch: the national grant and every chapter grant,
any pending request (an approval would grant a chapter role, and with it the
membership), any join left unfinished (`join_progress`), and every session.
Each account's wiki sessions end too, by back-channel logout.

The block is enforced at each way in: `requestMagicLink` and `/join` mail a
blocked address nothing, answering as for an unknown one so the form discloses
no block; `verifyMagicLink` refuses a link mailed before the block; and
`grantRole` throws `BlockedEmailError`, which the action wrappers answer with
its message. A revocation is refused when any account it would block is a
global admin, who would otherwise be locked out still holding every chapter;
that grant is the global roles page's to take first. The page asks before it
revokes, naming every account the block covers, each chapter role lost and any
chapter left without an admin. Unblocking (`global.members.unblock`) marks the
record lifted rather than deleting it, and restores nothing.

### Checking

In `packages/accounts/src/rbac/authorize.ts` and `src/actions/_shared.ts`:

- `requireCapability(locals, requirement)` — in page frontmatter. Returns a
  `Response` to return immediately, or `null` to proceed. It defaults the
  chapter to `locals.tenant`, because threading the id by hand and forgetting
  would silently drop every chapter-scoped grant and 403 the chapter's own
  admins.
- `requireChapterCapability(context, requirement)` — in actions. Throws an
  `ActionError`, and returns the chapter row so the handler can't operate
  cross-tenant. `defineChapterUpdateAction` calls it for the floor and again
  for each capability the submission's changes earned.
- `hasChapterAccess(roles, chapterId)` — a different question: "is this person
  in this chapter at all", for members-only pages and stored media (see
  [architecture.md](architecture.md#media)), not "may they do this".
- `hasChapterAdmin(roles, chapterId)` — whether a reader has a `/settings` page
  on a chapter: any one of `CHAPTER_ADMIN_CAPABILITIES`. The page and its link
  in the chapter's header both ask it, so the header can't offer a page that
  refuses.

The first global admin cannot be created through the UI (there'd be nobody to
grant it), so the bootstrap workflow seeds one. See
[environments.md](environments.md).

## Framing and headers

Middleware sets the security headers (`packages/accounts/src/http/securityHeaders.ts`)
on every response it produces — chapters' and the main website's account pages
alike — each only where the response didn't already set it, so a route that
sets a header owns it. That's per header, not per directive: a route setting its
own `Content-Security-Policy` replaces the whole policy and has to restate
everything it still wants (`accountSwitch.ts` does).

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
  up in files under `/_astro/` instead of `<style>` blocks.
- The per-chapter accent color rides on a `style` attribute on `<html>`
  (`src/layouts/document.ts`), not a `<style>` block.
- The rich-text editor's stored document reaches the client on a `data-`
  attribute (`src/lib/richtext/editor.client.ts`) rather than an `is:inline`
  script — which also keeps chapter-controlled JSON out of a script body, where
  a literal `</script>` would end the element early.

Nonces would add nothing: a nonce tells the inline scripts you wrote apart from
injected ones, and with no inline scripts there's nothing to tell apart. (Astro
has no nonce support in any case — its built-in CSP emits build-time hashes in
a `<meta>` tag, which can't cover markup that varies per request.)

The one concession is `style-src-attr 'unsafe-inline'`: pages use `style="..."`
attributes and ProseMirror sets more at runtime, and no nonce or hash can cover
a style _attribute_. It's scoped to attributes, so `style-src` still refuses
inline `<style>` elements. Style injection without script injection is a
defacement risk, not code execution. `astro dev` alone also admits inline
`<style>`, because Vite serves stylesheets that way; no build carries it.

`tests/e2e/security-headers.spec.ts` asserts the headers and then listens for
the browser's own `securitypolicyviolation` events across the app, because a
page that reintroduces an inline script or style still looks fine in dev while
the browser blocks it in production.

The rest of the policy:

- `style-src` and `font-src` each admit one other host, because the skins name
  Google Fonts families: `https://fonts.googleapis.com` for the stylesheet and
  `https://fonts.gstatic.com` for the files. Neither can run script.
- `img-src` and `connect-src` are `'self'`, plus our own other hosts in
  `img-src` on the accounts host, whose login page shows the chapter's logo,
  and the accounts host in `connect-src` on the website, whose header asks it
  who is signed in.
- `object-src 'none'` and `base-uri 'none'` — an injected `<base>` would
  silently repoint every relative form action and link, the login POST
  included.
- `frame-ancestors 'self'` on every page (the account-switch page narrows its
  own copy to `'none'`).
- `frame-src` names only exact third-party hosts a page embeds:
  `https://calendar.google.com` on chapter pages, for the home page's linked
  Google Calendar (`src/lib/events/googleCalendar.ts`) and on the website's
  `/members`. The website's `/join` alone also admits Cloudflare Turnstile in
  `script-src` and `frame-src`, since joining makes an account before any
  address is proven.
- `form-action` is `'self'` plus a wildcard over this deployment's own tenants
  and the website, e.g. `https://*.sortitionusa.org`, because browsers apply
  `form-action` to the _whole redirect chain_ a submission follows. Signing in
  and out both answer a POST with a redirect to a sibling host, so under a bare
  `'self'` the browser would block them. Our own tenants and no further: a form
  injected into a page still cannot ship what the visitor types to an origin we
  don't serve. `tenantCspSource` in `src/lib/tenant/urls.ts` builds it.

`SameSite=Lax` alone is not a substitute for `frame-ancestors`. It makes a
framed page harmless today — the session cookie isn't sent cross-site, so an
embedded `/settings` renders logged out — but that's a side effect of a cookie
attribute, not a framing decision; widening the cookie to `SameSite=None` for
any reason would silently make every authenticated page clickjackable. Lax
also treats sibling subdomains as same-site, so it wouldn't stop one chapter
framing another's admin. CSP `'self'` is per-origin and does.

## Development and test hooks

Two test-only hooks are gated behind `ENABLE_DEV_TENANT_HEADER`, which is set
only by `wrangler dev --var` in the e2e run and the integration test config —
never in `wrangler.jsonc`, and therefore never in a deployed Worker
(`tests/unit/dev-flags.spec.ts`):

- `X-Dev-Chapter-Slug` overrides tenant resolution for a single-host server.
  The e2e suite runs real hostnames instead, since alignment is a cross-host
  flow (see [testing.md](testing.md)).
- Magic-link tokens are written to `dev_magic_link_debug` instead of being
  emailed, and read back via `GET /api/test/last-token`, which 404s when the
  flag is unset.

Without the flag, the local environment (`DEPLOYMENT` "local", the top level of
`wrangler.jsonc`, which nothing deploys) prints each link in the dev server's
output instead of emailing it. It also offers the testing banner's "view as"
switcher on a chapter's pages (`src/lib/auth/devViewAs.ts`): a `dev_view_as`
cookie the middleware reads, after alignment, to make the request logged out
or a member, editor or admin of that chapter alone — the real account if one is
signed in, else `dev-viewer@example.org`, created on first use. It holds for
actions too. Anywhere but the local environment the cookie is ignored and the
switcher isn't drawn.

On the main website, `astro dev` draws a button in the same banner for every
account in the local database, and Log out. The accounts host's
`/api/dev/users` lists them to the website's origin, and `/api/dev/login?as=`
signs in as one straight off a GET — login CSRF anywhere real — and hands the
browser back to the website page it came from. Both 404 anywhere but the local
environment, and on any host but the accounts host.

Nothing else varies by environment: the dev and test servers set the same
cookies, with the same names and attributes, as a deployment — over https, or
on the dev servers' `sortitionusa.localhost` over http, which browsers treat as
secure (`crossHostScheme`).

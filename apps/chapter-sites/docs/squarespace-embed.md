# The chapters embed on Squarespace

`https://local.sortitionusa.org/embed/chapters` is the chapter map and list,
built to be framed by the organization's Squarespace site. It shows every
active chapter to anyone; a signed-in visitor's session reaches it, because
the Squarespace site lives at `sortitionusa.org` and is the same _site_ as
every host here.

## What it does

- **Signed in:** says so, and every chapter link opens in the top window.
- **Signed out:** a public chapter opens in the top window. A members-only one
  opens a sign-in panel inside the frame instead, since the login page can't be
  framed. The panel posts to `/api/auth/magic-link` with `from=embed`, which
  answers back on the embed rather than on `/login`.

The rest is the ordinary flow: the link arrives by email, the remembered
browser skips the confirmation, and verifying hands the visitor to the chapter.
A browser seen in the last 30 days never needs the email at all.

## The conversation with the parent page

All messages are plain objects with a `type`
(`src/lib/embed/parentMessages.ts`):

| Direction    | `type`                   | Carries       |
| ------------ | ------------------------ | ------------- |
| embed → page | `sortition-embed:ready`  | nothing       |
| embed → page | `sortition-embed:height` | `height` (px) |
| page → embed | `sortition-embed:member` | `email`       |

The embed accepts a message only from its own parent on one of the allowed
origins, and only fills in an empty field. The email is a convenience: it
pre-fills an address that still has to receive the link. Anything the
Squarespace page knows about its viewer, it learns in their browser, where it
can be rewritten — so it never signs anyone in.

## The Squarespace side

Paste into a Code Block on the Members Area page.

`currentMemberEmail` reads the signed-in member the way Squarespace's own
account page does, through endpoints it doesn't document — so they can change
without notice, and when they do it returns `null` and the visitor types their
address instead. Nothing breaks but the convenience.

- `SiteUserInfo`, a readable cookie, says whether a member is signed in. It
  carries their id and first name but not their email.
- `siteUserCrumb`, also readable, is the anti-forgery token Squarespace
  expects as `x-siteuser-xsrf-token` on its site-user API.
- `GET /api/site-users/account/profile` with that header answers with the
  member's profile, email included. It's same-origin from the Members Area
  page, so the member's own session authorizes it.
- Failing that, `/account/frame/login/reauthenticate` — the page Squarespace
  frames when it asks a member to sign in again — carries the address as
  `accountEmailAddress` in a `<script type="application/json"
id="bootstrap-data">` block. It's read as data and never run.

Check the profile response's shape once in devtools (Network, while signed in
as a member): the snippet looks for `email` or `accountEmailAddress`, at the
top level and under `profile`.

```html
<iframe
  id="sortition-chapters"
  src="https://local.sortitionusa.org/embed/chapters"
  title="Sortition USA local chapters"
  style="width: 100%; border: 0; min-height: 600px"
></iframe>
<script>
  (function () {
    var EMBED_ORIGIN = "https://local.sortitionusa.org";
    var frame = document.getElementById("sortition-chapters");

    function cookie(name) {
      var match = document.cookie.match(new RegExp("(?:^|; )" + name + "=([^;]*)"));
      return match ? decodeURIComponent(match[1]) : null;
    }

    function emailIn(body) {
      var source = (body && body.profile) || body || {};
      var email = source.email || source.accountEmailAddress;
      return typeof email === "string" ? email : null;
    }

    async function fromProfile(crumb) {
      var response = await fetch("/api/site-users/account/profile", {
        credentials: "same-origin",
        headers: { "x-siteuser-xsrf-token": crumb },
      });
      return response.ok ? emailIn(await response.json()) : null;
    }

    async function fromReauthenticateFrame() {
      var response = await fetch("/account/frame/login/reauthenticate", { credentials: "same-origin" });
      if (!response.ok) return null;
      var page = new DOMParser().parseFromString(await response.text(), "text/html");
      var data = page.getElementById("bootstrap-data");
      return data ? emailIn(JSON.parse(data.textContent)) : null;
    }

    async function currentMemberEmail() {
      var info = JSON.parse(cookie("SiteUserInfo") || "{}");
      if (!info.authenticated) return null;

      var crumb = cookie("siteUserCrumb");
      var email = crumb
        ? await fromProfile(crumb).catch(function () {
            return null;
          })
        : null;
      return email || fromReauthenticateFrame();
    }

    window.addEventListener("message", async function (event) {
      if (event.origin !== EMBED_ORIGIN || event.source !== frame.contentWindow) return;
      var data = event.data || {};
      if (data.type === "sortition-embed:ready") {
        var email = await currentMemberEmail().catch(function () {
          return null;
        });
        if (email) {
          frame.contentWindow.postMessage({ type: "sortition-embed:member", email: email }, EMBED_ORIGIN);
        }
      }
      if (data.type === "sortition-embed:height" && typeof data.height === "number") {
        frame.style.height = data.height + "px";
      }
    });
  })();
</script>
```

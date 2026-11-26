# The chapters embed on Squarespace

`https://chapters.sortitionusa.org/embed/chapters` is the chapter map and list,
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

| Direction    | `type`                    | Carries       |
| ------------ | ------------------------- | ------------- |
| embed → page | `sortition-embed:ready`   | nothing       |
| embed → page | `sortition-embed:height`  | `height` (px) |
| embed → page | `sortition-embed:leaving` | nothing       |
| page → embed | `sortition-embed:member`  | `email`       |

The embed accepts a message only from its own parent on one of the allowed
origins, and only fills in an empty field. The email is a convenience: it
pre-fills an address that still has to receive the link. Anything the
Squarespace page knows about its viewer, it learns in their browser, where it
can be rewritten — so it never signs anyone in.

## The Squarespace side

Paste into a Code Block on the Members Area page. The iframe is invisible
except while a page that has said it's ready is in it: the embed says so on
every page it serves, and says when it's leaving one. A page that fails — the
site down, a deploy that 404s, a browser refusing to frame it — never says
ready, so its error page is never seen. Before the first one the frame is no
height at all, so one that never loads takes no space. It also stays
invisible wherever the script doesn't run, so keep the two together.

`currentMemberEmail` reads the member the way Squarespace's own sign-in dialog
does, through a page it doesn't document — so it can change without notice,
and when it does this returns `null` and the visitor types their address
instead. Nothing breaks but the convenience.

`/account/frame/login/reauthenticate` is the page Squarespace frames when it
asks a member to sign in again. It carries their address as
`accountEmailAddress` in a `<script type="application/json"
id="bootstrap-data">` block, which the snippet parses as data and never runs.
It answers even after the member's session has lapsed, since asking them to
sign in again as themselves is its job.

Two other routes were tried and dropped. The `SiteUserInfo` cookie carries a
member id and first name but no email, and it outlives the session: it went on
saying `authenticated: true` after Squarespace had stopped treating the member
as signed in. `GET /api/site-users/account/profile` returns the full profile,
but only to a live session, and answered 401 to the same member.

```html
<iframe
  id="sortition-chapters"
  src="https://chapters.sortitionusa.org/embed/chapters"
  title="Sortition USA local chapters"
  style="width: 100%; height: 0; border: 0; visibility: hidden"
></iframe>
<script>
  (function () {
    var EMBED_ORIGIN = "https://chapters.sortitionusa.org";
    var frame = document.getElementById("sortition-chapters");

    async function currentMemberEmail() {
      var response = await fetch("/account/frame/login/reauthenticate", { credentials: "same-origin" });
      if (!response.ok) return null;
      var page = new DOMParser().parseFromString(await response.text(), "text/html");
      var data = page.getElementById("bootstrap-data");
      var email = data ? JSON.parse(data.textContent).accountEmailAddress : null;
      return typeof email === "string" ? email : null;
    }

    window.addEventListener("message", async function (event) {
      if (event.origin !== EMBED_ORIGIN) return;
      var data = event.data || {};
      // Sent as the frame's page goes away, so it arrives with no source to
      // check — the sender is gone. It can only hide the frame, so the origin
      // is enough. Everything else must come from this frame.
      if (data.type === "sortition-embed:leaving") {
        frame.style.visibility = "hidden";
        return;
      }
      if (event.source !== frame.contentWindow) return;
      if (data.type === "sortition-embed:height" && typeof data.height === "number" && data.height > 0) {
        frame.style.height = data.height + "px";
      }
      if (data.type === "sortition-embed:ready") {
        frame.style.visibility = "visible";
        var email = await currentMemberEmail().catch(function () {
          return null;
        });
        if (email) {
          frame.contentWindow.postMessage({ type: "sortition-embed:member", email: email }, EMBED_ORIGIN);
        }
      }
    });
  })();
</script>
```

import type { APIRoute } from "astro";
import { photoUrlOf } from "@sortitionusa/accounts/accounts/photos";
import { displayNameOf } from "@sortitionusa/accounts/accounts/profile";
import { chapterIdsOf, opensGlobalAdmin } from "@sortitionusa/accounts/rbac/authorize";
import { websiteCors } from "../../../lib/auth/websiteCors";

/**
 * Whether this browser is signed in, and as whom, for the main website's
 * header: a Login link, or the member menu and the account menu, which names
 * who is signed in as every other site's header does — their public name and
 * photo, and their address. The website can't tell for itself: the session
 * cookie is host-only to the accounts host (docs/auth.md).
 *
 * Only reachable on the accounts host, where sessions begin, and readable only
 * by the website's origin (`WEBSITE_ORIGIN`): CORS admits that one origin,
 * with credentials, and no other page can read the answer. It says no more
 * than the website's own admin pages show the same person about themselves,
 * and whether they are a global admin, for the menu's link to the admin area,
 * which is only a link: every admin page asks the roles again. `chapters` are
 * the ids of the chapters they hold a role in, so the chapter map offers them
 * no Join for one they're in already.
 *
 * The cookie reaches this request because the website and the accounts host are
 * the same site (sortitionusa.org); a branch preview's website, on another
 * site, always hears "no".
 */
export const GET: APIRoute = ({ locals, request }) => {
  if (locals.tenant.kind !== "global") return new Response("Not found", { status: 404 });

  const headers = new Headers({
    "Content-Type": "application/json",
    // Signing in or out changes the answer, and no cache may hold one browser's for another.
    "Cache-Control": "no-store",
    Vary: "Origin",
    ...websiteCors(locals.origins, request),
  });

  const { user } = locals;
  // The photo's path on the website, which serves uploads at the same /photos/ but the
  // about page's advisors' photos at /people/ alone.
  const body = user
    ? {
        signedIn: true,
        account: {
          email: user.email,
          name: displayNameOf(user),
          photo: photoUrlOf(user)?.replace(/^\/photos\/people\//, "/people/") ?? null,
          opensAdmin: opensGlobalAdmin(locals.roles),
        },
        chapters: chapterIdsOf(locals.roles),
      }
    : { signedIn: false };
  return new Response(JSON.stringify(body), { headers });
};

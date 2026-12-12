import { env } from "cloudflare:workers";
import type { APIRoute } from "astro";
import { establishSession } from "@sortitionusa/accounts/auth/session";
import { stampGlobalAuthEvent } from "@sortitionusa/accounts/auth/alignment";
import { handoffUrl } from "@sortitionusa/accounts/auth/chapterHandoff";
import { getUserById } from "@sortitionusa/accounts/db/users";
import { safeReturnPath } from "../../../lib/tenant/urls";
import { destinationOrigin, handoffTargetOf, type Destination } from "../../../lib/tenant/destination";

/**
 * Local development only: log in as `as` (a user id) at once, with no emailed
 * link, and land on the main website at `next`, as a real login does (verify.ts).
 * A session from a GET is login CSRF anywhere real, which is why this answers
 * nothing on any deployment but `local` — never deployed — and only on the
 * accounts host. The website's testing banner links here (users.ts).
 */
export const GET: APIRoute = async ({ cookies, locals, request, url }) => {
  if (env.DEPLOYMENT !== "local" || locals.tenant.kind !== "global") {
    return new Response("Not found", { status: 404 });
  }
  const user = await getUserById(env.DB, url.searchParams.get("as") ?? "");
  if (!user) return new Response("No such user", { status: 404 });

  const host = request.headers.get("host") ?? "";
  await establishSession(env.DB, cookies, user.id, host);
  stampGlobalAuthEvent(cookies, host, env.ROOT_DOMAIN);

  const website: Destination = { kind: "website" };
  const path = safeReturnPath(url.searchParams.get("next"));
  const location =
    (await handoffUrl(
      { db: env.DB, cookies, host, rootDomain: env.ROOT_DOMAIN },
      user.id,
      handoffTargetOf(website),
      destinationOrigin(website, locals.origins),
      path,
    )) ?? `${locals.origins.website()}${path}`;
  return new Response(null, { status: 302, headers: { Location: location } });
};

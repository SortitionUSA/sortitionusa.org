import { env } from "cloudflare:workers";
import type { APIRoute } from "astro";
import { destinationFrom, destinationOrigin } from "../../../lib/tenant/destination";
import { stampGlobalAuthEvent } from "@sortitionusa/accounts/auth/alignment";

/**
 * The accounts host's half of a logout that started on a chapter or the main
 * website.
 *
 * Deliberately does nothing but stamp: the sessions are already gone (the
 * chapter's POST deleted every row for the user), and this host's own cookie
 * is cleared by loadSession() when it fails to validate. That's what makes it
 * safe as a GET — the worst a forged request can do is provoke one alignment
 * round trip in the browser it's aimed at.
 *
 * Stamping is not optional, though: without it every chapter would keep
 * thinking it was in step and would never notice the logout.
 */
export const GET: APIRoute = async ({ locals, url, cookies, request }) => {
  if (locals.tenant.kind !== "global") return new Response("Not found", { status: 404 });

  stampGlobalAuthEvent(cookies, request.headers.get("host") ?? "", env.ROOT_DOMAIN);

  const destination = await destinationFrom(env.DB, url.searchParams);
  const target = destination ? `${destinationOrigin(destination, locals.origins)}/` : "/";

  return new Response(null, { status: 302, headers: { Location: target } });
};

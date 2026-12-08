import { env } from "cloudflare:workers";
import type { APIRoute } from "astro";
import { issueSsoHandoff } from "@sortitionusa/accounts/auth/sso";
import { setHandoffNonce } from "@sortitionusa/accounts/auth/handoffNonce";
import { safeReturnPath } from "../../../lib/tenant/urls";
import { destinationFrom, destinationOrigin, handoffTargetOf } from "../../../lib/tenant/destination";

function redirectTo(url: string): Response {
  return new Response(null, { status: 302, headers: { Location: url } });
}

/**
 * The global half of session alignment (src/lib/auth/alignment.ts).
 *
 * A chapter, or the main website, sends a browser here when the hint says the
 * accounts host has authenticated since it last looked. This endpoint answers with one
 * of three redirects back, and the chapter acts on whichever it gets:
 *
 *   token=…            → a handoff to redeem, exactly as a deliberate jump
 *   state=signed_out   → nobody is signed in here; end any session there
 *   state=denied       → signed in, but not as somebody who may be there
 *
 * The two `state` answers end a session, so they carry the chapter's ticket
 * back — see consumeAlignmentTicket(). This route only relays it.
 *
 * The authority is the global session cookie read below: the hint that sent
 * the browser here proves nothing, and a forged one lands on the signed_out
 * answer. Nothing in the query string is trusted either — the chapter is
 * resolved from the chapters table and the origin rebuilt from its own slug,
 * so `?chapter=` can't point the browser anywhere we didn't choose; nor can
 * `?site=website`, which names the one origin the environment gives the website
 * (lib/tenant/destination.ts).
 */
export const GET: APIRoute = async ({ locals, url, cookies, request }) => {
  if (locals.tenant.kind !== "global") return new Response("Not found", { status: 404 });

  const destination = await destinationFrom(env.DB, url.searchParams);
  if (!destination) return new Response("Not found", { status: 404 });

  const returnPath = safeReturnPath(url.searchParams.get("return"));
  const ticket = url.searchParams.get("ticket") ?? "";
  const origin = destinationOrigin(destination, locals.origins);
  const back = (params: Record<string, string>) =>
    redirectTo(`${origin}/api/auth/sso?${new URLSearchParams({ ...params, return: returnPath, ticket })}`);

  if (!locals.user) return back({ state: "signed_out" });

  // Refuses a chapter unless the user is a global admin or holds a role on it.
  // Alignment made this the whole cross-tenant boundary: before, a handoff
  // began with a deliberate click on a chapter the dashboard had already
  // filtered; now any visit to any chapter's URL asks for one.
  const issued = await issueSsoHandoff(env.DB, locals.user.id, handoffTargetOf(destination));
  if (!issued) return back({ state: "denied" });

  setHandoffNonce(
    cookies,
    issued.nonce,
    request.headers.get("host") ?? "",
    env.ROOT_DOMAIN,
    issued.hashedToken,
  );
  return back({ token: issued.token });
};

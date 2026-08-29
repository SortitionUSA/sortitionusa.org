import { env } from "cloudflare:workers";
import type { APIRoute } from "astro";
import { getChapterBySlug } from "../../../lib/db/chapters";
import { issueSsoHandoff } from "../../../lib/auth/sso";
import { setHandoffNonce } from "../../../lib/auth/handoffNonce";
import { chapterHostname, safeReturnPath, siblingOrigin } from "../../../lib/tenant/urls";

function redirectTo(url: string): Response {
  return new Response(null, { status: 302, headers: { Location: url } });
}

/**
 * The global half of session alignment (src/lib/auth/alignment.ts).
 *
 * A chapter sends a browser here when the hint says the global host has
 * authenticated since that chapter last looked. This endpoint answers with one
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
 * so `?chapter=` can't point the browser anywhere we didn't choose.
 */
export const GET: APIRoute = async ({ locals, url, cookies, request }) => {
  if (locals.tenant.kind !== "global") return new Response("Not found", { status: 404 });

  const slug = url.searchParams.get("chapter");
  const chapter = slug ? await getChapterBySlug(env.DB, slug) : null;
  if (!chapter || chapter.status !== "active") return new Response("Not found", { status: 404 });

  const returnPath = safeReturnPath(url.searchParams.get("return"));
  const ticket = url.searchParams.get("ticket") ?? "";
  const origin = siblingOrigin(url, chapterHostname(chapter.slug, env.ROOT_DOMAIN));
  const back = (params: Record<string, string>) =>
    redirectTo(`${origin}/api/auth/sso?${new URLSearchParams({ ...params, return: returnPath, ticket })}`);

  if (!locals.user) return back({ state: "signed_out" });

  // Refuses unless the user is a global admin or holds a role on this chapter.
  // Alignment made this the whole cross-tenant boundary: before, a handoff
  // began with a deliberate click on a chapter the dashboard had already
  // filtered; now any visit to any chapter's URL asks for one.
  const issued = await issueSsoHandoff(env.DB, locals.user.id, chapter.id);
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

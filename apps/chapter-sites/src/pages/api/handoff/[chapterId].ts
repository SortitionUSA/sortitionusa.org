import { env } from "cloudflare:workers";
import type { APIRoute } from "astro";
import { getChapterById } from "../../../lib/db/chapters";
import { issueSsoHandoff } from "../../../lib/auth/sso";
import { setHandoffNonce } from "../../../lib/auth/handoffNonce";
import { chapterHostname, siblingOrigin } from "../../../lib/tenant/urls";

function redirectTo(path: string): Response {
  return new Response(null, { status: 302, headers: { Location: path } });
}

/**
 * Only reachable on local.sortitionusa.org (the global tenant). Mints a
 * short-lived SSO handoff token and redirects straight to the target
 * chapter's own /api/auth/sso endpoint, which establishes a normal
 * host-scoped session there. No *session* cookie is ever shared across
 * subdomains — the one cookie set here is the handoff nonce, which
 * authenticates nothing by itself (see ../../../lib/auth/handoffNonce.ts) and
 * exists so the resulting URL is useless in any browser but this one.
 */
export const GET: APIRoute = async ({ params, locals, cookies, request, url }) => {
  if (locals.tenant.kind !== "global") return new Response("Not found", { status: 404 });
  if (!locals.user) return redirectTo("/login");

  const chapterId = params.chapterId;
  if (!chapterId) return new Response("Bad request", { status: 400 });

  const chapter = await getChapterById(env.DB, chapterId);
  if (!chapter || chapter.status !== "active") return new Response("Not found", { status: 404 });

  const issued = await issueSsoHandoff(env.DB, locals.user.id, chapter.id);
  if (!issued) return new Response("Forbidden", { status: 403 });

  setHandoffNonce(
    cookies,
    issued.nonce,
    request.headers.get("host") ?? "",
    env.ROOT_DOMAIN,
    issued.hashedToken,
  );

  const origin = siblingOrigin(url, chapterHostname(chapter.slug, env.ROOT_DOMAIN));
  const query = new URLSearchParams({ token: issued.token, return: "/admin" });
  return redirectTo(`${origin}/api/auth/sso?${query}`);
};

import { env } from "cloudflare:workers";
import type { APIRoute } from "astro";
import { getChapterById } from "@sortitionusa/accounts/db/chapters";
import { handoffUrl } from "@sortitionusa/accounts/auth/chapterHandoff";

function redirectTo(path: string): Response {
  return new Response(null, { status: 302, headers: { Location: path } });
}

/**
 * Only reachable on accounts.sortitionusa.org (the global tenant). Mints a
 * short-lived SSO handoff token and redirects straight to the target
 * chapter's own /api/auth/sso endpoint, which establishes a normal
 * host-scoped session there. No *session* cookie is ever shared across
 * subdomains — the one cookie set here is the handoff nonce, which
 * authenticates nothing by itself (see packages/accounts' auth/handoffNonce.ts) and
 * exists so the resulting URL is useless in any browser but this one.
 */
export const GET: APIRoute = async ({ params, locals, cookies, request }) => {
  if (locals.tenant.kind !== "global") return new Response("Not found", { status: 404 });
  if (!locals.user) return redirectTo("/login");

  const chapterId = params.chapterId;
  if (!chapterId) return new Response("Bad request", { status: 400 });

  const chapter = await getChapterById(env.DB, chapterId);
  if (!chapter || chapter.status !== "active") return new Response("Not found", { status: 404 });

  const handoff = await handoffUrl(
    { db: env.DB, cookies, host: request.headers.get("host") ?? "", rootDomain: env.ROOT_DOMAIN },
    locals.user.id,
    { kind: "chapter", chapterId: chapter.id },
    locals.origins.chapter(chapter.slug),
    "/settings",
  );
  return handoff ? redirectTo(handoff) : new Response("Forbidden", { status: 403 });
};

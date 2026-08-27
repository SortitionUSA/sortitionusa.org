import { env } from "cloudflare:workers";
import type { APIRoute } from "astro";
import { getChapterById } from "../../../lib/db/chapters";
import { issueSsoHandoff } from "../../../lib/auth/sso";

function redirectTo(path: string): Response {
  return new Response(null, { status: 302, headers: { Location: path } });
}

/**
 * Only reachable on local.sortitionusa.org (the global tenant). Mints a
 * short-lived SSO handoff token and redirects straight to the target
 * chapter's own /api/auth/sso endpoint, which establishes a normal
 * host-scoped session there. No cookie is ever shared across subdomains.
 */
export const GET: APIRoute = async ({ params, locals }) => {
  if (locals.tenant.kind !== "global") return new Response("Not found", { status: 404 });
  if (!locals.user) return redirectTo("/login");

  const chapterId = params.chapterId;
  if (!chapterId) return new Response("Bad request", { status: 400 });

  const chapter = await getChapterById(env.DB, chapterId);
  if (!chapter || chapter.status !== "active") return new Response("Not found", { status: 404 });

  const token = await issueSsoHandoff(env.DB, locals.user.id, chapter.id);
  if (!token) return new Response("Forbidden", { status: 403 });

  const target = `https://${chapter.slug}.${env.ROOT_DOMAIN}/api/auth/sso?token=${encodeURIComponent(token)}`;
  return redirectTo(target);
};

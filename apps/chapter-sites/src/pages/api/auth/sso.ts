import { env } from "cloudflare:workers";
import type { APIRoute } from "astro";
import { redeemSsoHandoff } from "../../../lib/auth/sso";
import { establishSession } from "../../../lib/auth/session";

export const GET: APIRoute = async ({ url, locals, cookies, request }) => {
  const token = url.searchParams.get("token");
  const tenant = locals.tenant;

  if (!token || tenant.kind !== "chapter") {
    return new Response(null, { status: 302, headers: { Location: "/login?error=invalid_handoff" } });
  }

  const result = await redeemSsoHandoff(env.DB, token);
  if (!result || result.targetChapterId !== tenant.chapter.id) {
    return new Response(null, { status: 302, headers: { Location: "/login?error=invalid_handoff" } });
  }

  const host = request.headers.get("host") ?? "";
  await establishSession(env.DB, cookies, result.userId, host);

  return new Response(null, { status: 302, headers: { Location: "/admin" } });
};

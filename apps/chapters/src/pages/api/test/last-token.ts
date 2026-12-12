import { env } from "cloudflare:workers";
import type { APIRoute } from "astro";

/**
 * Test/dev-only. Only responds (never 404s) when ENABLE_DEV_TENANT_HEADER is
 * set, which never happens in a real deployment — see src/middleware.ts and
 * packages/accounts' auth/magicLink.ts's debugCapture hook.
 */
export const GET: APIRoute = async ({ url }) => {
  if (env.ENABLE_DEV_TENANT_HEADER !== "true") {
    return new Response("Not found", { status: 404 });
  }

  const email = url.searchParams.get("email")?.trim().toLowerCase();
  const purpose = url.searchParams.get("purpose");
  if (!email || (purpose !== "login" && purpose !== "signup")) {
    return new Response("Bad request", { status: 400 });
  }

  const row = await env.DB.prepare(
    "SELECT raw_token FROM dev_magic_link_debug WHERE email = ? AND purpose = ?",
  )
    .bind(email, purpose)
    .first<{ raw_token: string }>();

  if (!row) return new Response("Not found", { status: 404 });
  return new Response(JSON.stringify({ token: row.raw_token }), {
    headers: { "Content-Type": "application/json" },
  });
};

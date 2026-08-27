import { env } from "cloudflare:workers";
import type { APIRoute } from "astro";
import { verifyMagicLink } from "../../../lib/auth/magicLink";
import { establishSession } from "../../../lib/auth/session";

function redirectTo(path: string): Response {
  return new Response(null, { status: 302, headers: { Location: path } });
}

export const GET: APIRoute = async ({ url, locals, cookies, request }) => {
  const token = url.searchParams.get("token");
  if (!token) return redirectTo("/login?error=invalid_token");

  const db = env.DB;
  const result = await verifyMagicLink(db, token);
  const host = request.headers.get("host") ?? "";
  const homePath = locals.tenant.kind === "global" ? "/" : "/admin";

  switch (result.outcome) {
    case "invalid":
      return redirectTo("/login?error=invalid_token");
    case "logged_in":
      await establishSession(db, cookies, result.user.id, host);
      return redirectTo(homePath);
    case "signed_up":
      await establishSession(db, cookies, result.user.id, host);
      return redirectTo(result.membershipPending ? "/signup/pending" : "/admin");
  }
};

import { env } from "cloudflare:workers";
import type { APIRoute } from "astro";
import { destroySession } from "../../../lib/auth/session";

export const POST: APIRoute = async ({ cookies }) => {
  await destroySession(env.DB, cookies);
  return new Response(null, { status: 302, headers: { Location: "/" } });
};

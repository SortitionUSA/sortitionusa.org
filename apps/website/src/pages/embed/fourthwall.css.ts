import type { APIRoute } from "astro";
import { fourthwallCss } from "../../lib/fourthwall";

export const GET: APIRoute = () =>
  new Response(fourthwallCss, { headers: { "content-type": "text/css; charset=utf-8" } });

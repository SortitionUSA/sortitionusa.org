import type { APIRoute } from "astro";
import { fourthwallJs } from "../../lib/fourthwall";

export const GET: APIRoute = () =>
  new Response(fourthwallJs, { headers: { "content-type": "text/javascript; charset=utf-8" } });

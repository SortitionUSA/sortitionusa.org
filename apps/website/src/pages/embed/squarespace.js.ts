import type { APIRoute } from "astro";
import { squarespaceJs } from "../../lib/squarespacePages";

export const GET: APIRoute = () =>
  new Response(squarespaceJs, { headers: { "content-type": "text/javascript; charset=utf-8" } });

import type { APIRoute } from "astro";
import { squarespaceCss } from "../../lib/squarespaceShop";

export const GET: APIRoute = () =>
  new Response(squarespaceCss, { headers: { "content-type": "text/css; charset=utf-8" } });

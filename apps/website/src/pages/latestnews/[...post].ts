import type { APIRoute } from "astro";
import { SQUARESPACE } from "@sortitionusa/astro/organization/squarespace";

// The old site's news, which has no place here yet (old-pages.mjs). On request, since a
// redirect built ahead would need every post listed.
export const prerender = false;

export const GET: APIRoute = ({ url }) =>
  Response.redirect(`${SQUARESPACE}${url.pathname}${url.search}`, 302);

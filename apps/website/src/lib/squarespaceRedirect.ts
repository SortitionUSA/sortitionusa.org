import type { APIRoute } from "astro";
import { SQUARESPACE } from "@sortitionusa/astro/organization/squarespace";

/*
 * The store's addresses on the bare domain, from when it was the Squarespace site: once this
 * site serves the bare domain, an old link to the shop, the store or a product still reaches
 * the same page on Squarespace. The host is always SQUARESPACE's, whatever the path.
 */
export const toSquarespace: APIRoute = ({ url }) =>
  Response.redirect(`${SQUARESPACE}${url.pathname}${url.search}`, 301);

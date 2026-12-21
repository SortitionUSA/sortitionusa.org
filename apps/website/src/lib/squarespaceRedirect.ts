import type { APIRoute } from "astro";
import { SQUARESPACE } from "@sortitionusa/astro/organization/squarespace";
import { STORE } from "@sortitionusa/astro/organization/store";

/*
 * The store's addresses on the bare domain, from when it was the Squarespace site: once this
 * site serves the bare domain, an old link to the shop, the store or a product still reaches
 * the same page on Squarespace. The host is always SQUARESPACE's, whatever the path.
 */
export const toSquarespace: APIRoute = ({ url }) =>
  Response.redirect(`${SQUARESPACE}${url.pathname}${url.search}`, 301);

/*
 * The old site's second store (`/store-1` and what's under it), whose products the shop took
 * over: any of its addresses goes to the shop. Temporary, as the shop is to move.
 */
export const toShop: APIRoute = () => Response.redirect(STORE, 302);

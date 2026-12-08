import type { APIRoute } from "astro";
import { STORE } from "@sortitionusa/astro/organization/store";

/*
 * The store's addresses on the bare domain, from when it was the Squarespace site: once this
 * site serves the bare domain, an old link to the shop, the store or a product reaches the
 * Fourthwall shop's front page. Its product pages have addresses of their own, so none is
 * carried over.
 */
export const toStore: APIRoute = () => Response.redirect(`${STORE}/`, 301);

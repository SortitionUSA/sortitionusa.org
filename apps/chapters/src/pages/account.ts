import type { APIRoute } from "astro";

/** Someone's account is the main website's page, from a chapter and the accounts host alike. */
export const GET: APIRoute = ({ locals, redirect }) => redirect(`${locals.origins.website()}/account`, 302);

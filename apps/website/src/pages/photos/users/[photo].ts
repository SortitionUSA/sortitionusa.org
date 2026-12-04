import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import { servePhoto } from "../../../lib/peopleMedia";

// On request, like /people/: a co-chair's own photo, uploaded on chapters.
export const prerender = false;

export const ALL: APIRoute = ({ request }) => servePhoto(request, env);

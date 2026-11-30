import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import { servePhoto } from "../../lib/peopleMedia";

// On request: a photo is an object in the shared bucket, not a file in the build.
export const prerender = false;

export const ALL: APIRoute = ({ request }) => servePhoto(request, env);

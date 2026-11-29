import type { APIRoute, GetStaticPaths } from "astro";
import { logoPaths } from "@sortitionusa/astro/skins/index";

// Files, the same for every tenant, so they are built once and served as static assets.
export const prerender = true;

export const getStaticPaths = logoPaths satisfies GetStaticPaths;

export const GET: APIRoute = ({ props }) =>
  new Response(props.body, { headers: { "content-type": "image/svg+xml" } });

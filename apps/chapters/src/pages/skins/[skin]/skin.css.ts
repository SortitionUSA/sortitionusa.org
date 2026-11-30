import type { APIRoute, GetStaticPaths } from "astro";
import { skinCssPaths } from "@sortitionusa/astro/skins/index";

// Files, the same for every tenant, so they are built once and served as static assets.
export const prerender = true;

export const getStaticPaths = skinCssPaths satisfies GetStaticPaths;

export const GET: APIRoute = ({ props }) =>
  new Response(props.body, { headers: { "content-type": "text/css; charset=utf-8" } });

import type { APIRoute, GetStaticPaths } from "astro";
import { logoPaths } from "@sortitionusa/astro/skins/logos";

export const getStaticPaths = logoPaths satisfies GetStaticPaths;

export const GET: APIRoute = ({ props }) =>
  new Response(props.body, { headers: { "content-type": "image/svg+xml" } });

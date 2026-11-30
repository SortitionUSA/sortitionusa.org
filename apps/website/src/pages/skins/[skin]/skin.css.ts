import type { APIRoute, GetStaticPaths } from "astro";
import { skinCssPaths } from "@sortitionusa/astro/skins/index";

export const getStaticPaths = skinCssPaths satisfies GetStaticPaths;

export const GET: APIRoute = ({ props }) =>
  new Response(props.body, { headers: { "content-type": "text/css; charset=utf-8" } });

import type { APIRoute, GetStaticPaths } from "astro";
import { skins } from "../../../lib/skins";
import { skinCss } from "../../../lib/skinFiles";

export const getStaticPaths = (() =>
  skins.map(({ slug, skin }) => ({ params: { skin: slug }, props: { skin } }))) satisfies GetStaticPaths;

export const GET: APIRoute = ({ props }) =>
  new Response(skinCss(props.skin), { headers: { "content-type": "text/css; charset=utf-8" } });

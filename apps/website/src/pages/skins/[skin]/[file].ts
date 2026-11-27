import type { APIRoute, GetStaticPaths } from "astro";
import { mark, skins } from "../../../lib/skins";
import { LOGO_FILES, logoSvg } from "../../../lib/skinFiles";

export const getStaticPaths = (() =>
  skins.flatMap(({ slug, skin, logo }) =>
    LOGO_FILES.map((file) => ({
      params: { skin: slug, file },
      props: { svg: logoSvg(file, skin, logo, mark) },
    })),
  )) satisfies GetStaticPaths;

export const GET: APIRoute = ({ props }) =>
  new Response(props.svg, { headers: { "content-type": "image/svg+xml" } });

import type { APIRoute } from "astro";
import { DEFAULT_SKIN, ROLES, refValue, skinNamed } from "@sortitionusa/astro/skins/index";
import { chaptersByState, getChapters, levels, stateLevel } from "../lib/chapters";
import { readDatabase } from "../lib/database";
import { MAP_VIEWBOX, STATE_OUTLINES } from "../lib/statePaths";

/*
  The homepage's small chapter map, as a file of its own so the page stays light and the
  browser can cache it: every state, those with chapters in their level's dark shade, as on
  the chapters page, and the rest in white, edged in the alternate ground the homepage shows
  it on. Built with the site, from the chapters then. Being an image, it can't read the
  page's skin, so it is drawn in the default skin's colors, and its coordinates are rounded
  to whole units, as fine as a map this small shows.
*/
export const GET: APIRoute = async () => {
  const { skin } = skinNamed(DEFAULT_SKIN);
  const byState = chaptersByState(await getChapters(readDatabase));
  const white = refValue(skin, ROLES["--color-surface"]!);
  const ground = refValue(skin, ROLES["--color-background-alt"]!);

  const states = STATE_OUTLINES.map((state) => {
    const list = byState.get(state.code);
    const level = list && stateLevel(list);
    const fill = level ? refValue(skin, [levels.indexOf(level) + 1, "dark"]) : white;
    const d = state.d.replace(/-?\d+\.\d+/g, (n) => String(Math.round(Number(n))));
    return { level, path: `<path fill="${fill}" d="${d}"/>` };
  });
  // As on the full map, states with chapters go last, so their outline survives the overlap.
  const paths = [...states.filter((s) => !s.level), ...states.filter((s) => s.level)].map((s) => s.path);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${MAP_VIEWBOX}"><g stroke="${ground}" stroke-width="1.6" stroke-linejoin="round">${paths.join("")}</g></svg>`;
  return new Response(svg, { headers: { "content-type": "image/svg+xml" } });
};

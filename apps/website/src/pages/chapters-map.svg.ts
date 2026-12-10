import type { APIRoute } from "astro";
import {
  DEFAULT_SKIN,
  ROLES,
  literalTheme,
  refValue,
  skinNamed,
  tokens,
} from "@sortitionusa/astro/skins/index";
import { UNGROUPED_GRAY, chaptersByState, getChapters, levelGroup, stateLevel } from "../lib/chapters";
import { readLiveDatabase } from "../lib/liveDatabase";
import { MAP_VIEWBOX, STATE_OUTLINES } from "../lib/statePaths";

/*
  The homepage's small chapter map, as a file of its own so the page stays light and the
  browser can cache it: every state, those with chapters in their level's faded dark shade,
  as on the chapters page, and the rest in white, every state edged as there too. Being an
  image, it can't read the page's skin, so it is drawn in the default skin's colors, and its
  coordinates are rounded to whole units, as fine as a map this small shows.

  On request, from the database the chapter sites save to, as the chapters page is; a browser
  keeps it a day, so a chapter's change reaches a returning visitor's homepage within a day. A
  change to how it's drawn bumps `v` in the homepage's link to it, so none waits a day for that.
*/
export const prerender = false;

export const GET: APIRoute = async () => {
  const { skin } = skinNamed(DEFAULT_SKIN);
  const byState = chaptersByState(await getChapters(readLiveDatabase));
  const white = refValue(skin, ROLES["--color-surface"]!);
  const edge = refValue(skin, ROLES["--color-border-strong"]!);
  // The faded dark shade is the dark one at --opacity-faded.
  const faded = parseFloat(literalTheme(skin, tokens)["--opacity-faded"]!) / 100;

  const states = STATE_OUTLINES.map((state) => {
    const list = byState.get(state.code);
    const level = list && stateLevel(list);
    const group = level && levelGroup(level);
    const fill = level
      ? `fill="${refValue(skin, group ? [group, "dark"] : UNGROUPED_GRAY)}" fill-opacity="${faded}"`
      : `fill="${white}"`;
    const d = state.d.replace(/-?\d+\.\d+/g, (n) => String(Math.round(Number(n))));
    return { level, path: `<path ${fill} d="${d}"/>` };
  });
  // As on the full map, states with chapters go last, so their outline survives the overlap.
  const paths = [...states.filter((s) => !s.level), ...states.filter((s) => s.level)].map((s) => s.path);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${MAP_VIEWBOX}"><g stroke="${edge}" stroke-width="1.6" stroke-linejoin="round">${paths.join("")}</g></svg>`;
  return new Response(svg, {
    headers: { "content-type": "image/svg+xml", "cache-control": "public, max-age=86400" },
  });
};

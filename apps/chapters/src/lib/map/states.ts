import { STATE_OUTLINES, type StateOutline } from "./statePaths";

export { DC_POINT, MAP_VIEWBOX, STATE_OUTLINES, type StateOutline } from "./statePaths";

/**
 * The states a chapter can be placed in, and the geometry the map draws them
 * with. One list, so a code that can be stored is a code that can be drawn.
 *
 * The 50 states plus D.C. — every Sortition USA chapter is a US local chapter,
 * and the territories have neither an outline in the projection nor a chapter.
 * Adding one means adding it to `scripts/generate-state-paths.mjs`, to
 * `packages/database/migrations/0007_chapter_state.sql`'s CHECK, and finding
 * a projection that draws it;
 * `tests/unit/states.spec.ts` fails until the first two agree.
 */
export const US_STATES: readonly StateOutline[] = STATE_OUTLINES;

/**
 * `chapters.state_code` is TEXT with a CHECK naming exactly these values plus
 * the empty string, so unlike the timezone list (see ../time/timezones.ts)
 * this one is frozen in the schema as well as here. It can be: the states
 * don't change with a data release, and a stored code the map can't draw is a
 * chapter that silently isn't on it.
 */
export const US_STATE_CODES: readonly string[] = US_STATES.map((state) => state.code);

/**
 * What the Design form's state `<select>` may submit: a state, or "" for a
 * chapter that isn't on the map yet.
 *
 * Tuple-typed for `z.enum()`, which is how the write path refuses anything
 * else. "" is a real option rather than an absence — a chapter whose state is
 * unknown, or one being taken off the map, has to be able to say so.
 */
export const CHAPTER_STATE_CODES = ["", ...US_STATE_CODES] as [string, ...string[]];

/** The state's name, or null for "" and for a code the map can't draw. */
export function stateName(code: string): string | null {
  return US_STATES.find((state) => state.code === code)?.name ?? null;
}

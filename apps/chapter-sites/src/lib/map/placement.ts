import type { ChapterRow } from "../db/types";
import { US_STATES, type StateOutline } from "./states";

export interface PlacedChapters<T> {
  /** Chapters by state code, for the map. A state can hold more than one. */
  byState: Map<string, T[]>;
  /**
   * The list under the map, in the map's own order (by state name) rather
   * than the chapters'. It is the map's index: a reader who has spotted a
   * filled state should find that state where they'd look for it
   * alphabetically.
   */
  placed: { state: StateOutline; chapters: T[] }[];
  /**
   * Chapters nobody has given a state yet. Listed rather than dropped: a
   * chapter that exists but isn't drawn would otherwise be invisible, and the
   * person who can fix that is whoever reads the list.
   */
  unplaced: T[];
}

/** Sorts the registry onto the map, describing each chapter with `toEntry`. */
export function placeChapters<T>(
  chapters: readonly ChapterRow[],
  toEntry: (chapter: ChapterRow) => T,
): PlacedChapters<T> {
  const byState = new Map<string, T[]>();
  const unplaced: T[] = [];
  for (const chapter of chapters) {
    const entry = toEntry(chapter);
    if (chapter.state_code === "") {
      unplaced.push(entry);
      continue;
    }
    byState.set(chapter.state_code, [...(byState.get(chapter.state_code) ?? []), entry]);
  }

  const placed = US_STATES.flatMap((state) => {
    const chaptersHere = byState.get(state.code) ?? [];
    return chaptersHere.length > 0 ? [{ state, chapters: chaptersHere }] : [];
  });

  return { byState, placed, unplaced };
}

import type { ChapterRow } from "../db/types";
import { stateName } from "./states";

/** The longest membership text a chapter can write. */
export const MAX_MEMBERSHIP_LENGTH = 2000;

type Place = Pick<ChapterRow, "scope" | "locality" | "state_code">;

/** Where a chapter is: "Berkeley, California", or its state alone; null for one with no state set. */
export function chapterLocation({ scope, locality, state_code }: Place): string | null {
  const place = scope === "local" ? locality.trim() : "";
  return [place, stateName(state_code)].filter(Boolean).join(", ") || null;
}

/** Why to join, on the chapter's page and the website's join page: the chapter's own words, or these. */
export function membershipText(chapter: Place & Pick<ChapterRow, "membership" | "display_name">): string {
  const place = chapterLocation(chapter) ?? chapter.display_name;
  return (
    chapter.membership.trim() ||
    // "Washington, D.C." ends the sentence itself.
    `Sign up to help bring sortition to ${place.replace(/\.$/, "")}.`
  );
}

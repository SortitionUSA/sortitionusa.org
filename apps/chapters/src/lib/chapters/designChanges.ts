import type { ChapterDesignUpdate } from "@sortitionusa/accounts/db/chapters";
import type { ChapterRow, ChapterVisibility } from "@sortitionusa/accounts/db/types";
import { changeSet, type ChangeSet } from "@sortitionusa/accounts/rbac/changes";
import { parseRichTextJson } from "../richtext/schema";
import {
  readCochairs,
  sameCochairs,
  type ChapterCochair,
  type CochairSlot,
} from "@sortitionusa/accounts/chapters/cochairs";
import { readChapterLinks, sameChapterLinks, type ChapterLink } from "@sortitionusa/accounts/chapters/links";

/**
 * What a submission of the Design form is asking for, once the handler has
 * finished parsing it: settled values, no form quirks left.
 */
export interface DesignIntent {
  description: string;
  /**
   * The document to store, already parsed and re-serialized — or `undefined`
   * for "the form didn't submit a new one", which is the no-JS path's answer
   * when the textarea came back exactly as it was rendered.
   */
  meetingLocationDoc: string | undefined;
  /**
   * `undefined` for "the form didn't offer it". Every chapter now takes
   * members and is public, so the form has no control for either; a chapter
   * that already set them otherwise keeps what it set.
   */
  acceptingMembers: boolean | undefined;
  requiresApproval: boolean;
  /** As `acceptingMembers`. */
  visibility: ChapterVisibility | undefined;
  themeAccentKey: string;
  timezone: string;
  /** A code from CHAPTER_STATE_CODES, or "" for "not on the map". */
  stateCode: string;
  /**
   * The level to store — or `undefined` for "the form didn't submit one",
   * which is what a reader without `chapter.level.edit` posts, because the
   * control was rendered to them as text rather than as an input.
   */
  level: string | undefined;
  goal: string;
  cochairs: Record<CochairSlot, ChapterCochair>;
  /** Every link the form now holds, in display order. */
  links: ChapterLink[];
  /** Whether a file came with the form. Its key isn't known until it lands. */
  replacingPhoto: boolean;
}

/**
 * The stored document as the write path would serialize it.
 *
 * Compared this way rather than against the raw column so that a save which
 * doesn't touch the location isn't charged for editing content: the editor
 * round-trips the document through the same parser, and two identical
 * documents can differ as strings over whitespace or key order alone. An
 * unparseable column canonicalizes to "", which makes any submission a real
 * change — the right answer, since storing the new one does fix the row.
 */
function storedMeetingLocationDoc(chapter: ChapterRow): string {
  const parsed = parseRichTextJson(chapter.meeting_location_doc);
  return parsed.ok ? JSON.stringify(parsed.doc) : "";
}

/**
 * Every field of the Design form, against the capability that changing it
 * needs. This is the whole of what the form is allowed to touch: the handler
 * writes what this returns, so a field missing here is a field that cannot be
 * saved, and a field with the wrong capability here is a field guarded by the
 * wrong permission. Nothing else about the form decides either question.
 */
export function designChanges(chapter: ChapterRow, intent: DesignIntent): ChangeSet<ChapterDesignUpdate> {
  const changes = changeSet<ChapterDesignUpdate>();

  // The chapter's own prose: what it says about itself, and where it meets.
  changes.field("description", "chapter.content.edit", chapter.description, intent.description);
  changes.field("goal", "chapter.content.edit", chapter.goal, intent.goal);
  if (intent.meetingLocationDoc !== undefined) {
    changes.field(
      "meetingLocationDoc",
      "chapter.content.edit",
      storedMeetingLocationDoc(chapter),
      intent.meetingLocationDoc,
    );
  }

  // Who may join, and who may read the page at all. The columns are 0/1, so
  // they are compared as booleans — against the integer, every save would
  // read as a change and quietly demand the capability for a toggle nobody
  // touched.
  //
  // Two of these are skipped when the form didn't offer them, as `level` is
  // below. An unrendered checkbox and an unticked one post the same nothing,
  // so compared anyway, every save would close the chapter to new members
  // and open a members-only one to everyone.
  if (intent.acceptingMembers !== undefined) {
    changes.field(
      "acceptingMembers",
      "chapter.membership.settings.edit",
      chapter.accepting_members === 1,
      intent.acceptingMembers,
    );
  }
  changes.field(
    "requiresApproval",
    "chapter.membership.settings.edit",
    chapter.requires_approval === 1,
    intent.requiresApproval,
  );
  if (intent.visibility !== undefined) {
    changes.field("visibility", "chapter.visibility.edit", chapter.visibility, intent.visibility);
  }

  changes.field("themeAccentKey", "chapter.theme.edit", chapter.theme_accent_key, intent.themeAccentKey);
  changes.field("timezone", "chapter.timezone.edit", chapter.timezone, intent.timezone);

  // Where the chapter sits on the national map. Its own capability rather than
  // part of the membership settings: it is the one field on this form whose
  // audience is every other chapter, and moving a pin on a shared map is not
  // the same permission as deciding who may join this one.
  changes.field("stateCode", "chapter.state.edit", chapter.state_code, intent.stateCode);

  // The one field on this form a chapter does not set about itself. Guarded
  // like any other, and skipped entirely when the form didn't offer it: a
  // reader who may not edit the level posts nothing for it, so there is
  // nothing to compare and nothing to write. Were it compared anyway, an
  // absent field would read as a change away from whatever the level is and
  // 403 every chapter admin trying to save the description.
  if (intent.level !== undefined) {
    changes.field("level", "chapter.level.edit", chapter.chapter_level, intent.level);
  }

  // Both slots move together, as they do in the database: the update writes a
  // slot whole, and comparing them as a pair keeps "changed" and "written"
  // describing the same thing.
  changes.field("cochairs", "chapter.cochairs.assign", readCochairs(chapter), intent.cochairs, sameCochairs);

  // The list moves as one, like the co-chairs: the column is written whole,
  // so it is compared whole. Read through the parser, so a stored entry the
  // reader would drop doesn't make every save look like an edit.
  changes.field("links", "chapter.links.edit", readChapterLinks(chapter), intent.links, sameChapterLinks);

  // Not a field: the key exists only once the upload has succeeded, so the
  // capability is required here and the bucket write happens after the check.
  changes.effect("chapter.photo.manage", intent.replacingPhoto);

  return changes;
}

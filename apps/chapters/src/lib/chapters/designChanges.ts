import type { ChapterDesignUpdate } from "@sortitionusa/accounts/db/chapters";
import type { ChapterRow, ChapterVisibility } from "@sortitionusa/accounts/db/types";
import { changeSet, type ChangeSet } from "@sortitionusa/accounts/rbac/changes";
import { readChapterLinks, sameChapterLinks, type ChapterLink } from "@sortitionusa/accounts/chapters/links";
import {
  readChapterResources,
  sameChapterResources,
  type ChapterResource,
} from "@sortitionusa/accounts/chapters/resources";

/**
 * What a section of the admin page is asking for, once its action has
 * finished parsing it: settled values, no form quirks left.
 *
 * An absent field is one the form didn't offer — it belongs to another
 * section, or this reader was shown it as text — and is neither compared nor
 * written. It must never be read as a blank: an unrendered checkbox and an
 * unticked one post the same nothing.
 */
export interface DesignIntent {
  displayName?: string;
  description?: string;
  website?: string;
  membership?: string;
  resources?: ChapterResource[];
  /**
   * No form offers these two: every chapter takes members and is public, and
   * one that was set otherwise keeps what it set.
   */
  acceptingMembers?: boolean;
  visibility?: ChapterVisibility;
  requiresApproval?: boolean;
  themeAccentKey?: string;
  timezone?: string;
  scope?: ChapterRow["scope"];
  /** A code from CHAPTER_STATE_CODES, or "" for "not on the map". */
  stateCode?: string;
  locality?: string;
  level?: string;
  /** Every link the form now holds, in display order. */
  links?: ChapterLink[];
  /** Whether a logo or favicon came with the form, or is to go. A new one's key isn't known until it lands. */
  changingImages?: boolean;
}

/**
 * Every field of the admin page, against the capability that changing it
 * needs. This is the whole of what its forms are allowed to touch: an action
 * writes what this returns, so a field missing here is a field that cannot be
 * saved, and a field with the wrong capability here is a field guarded by the
 * wrong permission. Nothing else about the forms decides either question.
 */
export function designChanges(chapter: ChapterRow, intent: DesignIntent): ChangeSet<ChapterDesignUpdate> {
  const changes = changeSet<ChapterDesignUpdate>();
  const field: typeof changes.field = (key, capability, current, next, equals) => {
    if (next !== undefined) changes.field(key, capability, current, next, equals);
  };

  field("displayName", "chapter.name.edit", chapter.display_name, intent.displayName);
  field("description", "chapter.content.edit", chapter.description, intent.description);
  field("website", "chapter.content.edit", chapter.website, intent.website);
  field("membership", "chapter.content.edit", chapter.membership, intent.membership);

  // Who may join, and who may read the chapter at all. The columns are 0/1, so
  // they are compared as booleans — against the integer, every save would
  // read as a change and quietly demand the capability for a toggle nobody
  // touched.
  field(
    "acceptingMembers",
    "chapter.membership.settings.edit",
    chapter.accepting_members === 1,
    intent.acceptingMembers,
  );
  field(
    "requiresApproval",
    "chapter.membership.settings.edit",
    chapter.requires_approval === 1,
    intent.requiresApproval,
  );
  field("visibility", "chapter.visibility.edit", chapter.visibility, intent.visibility);

  field("themeAccentKey", "chapter.theme.edit", chapter.theme_accent_key, intent.themeAccentKey);
  field("timezone", "chapter.timezone.edit", chapter.timezone, intent.timezone);

  // What the organization decides about a chapter, rather than the chapter.
  field("scope", "chapter.location.edit", chapter.scope, intent.scope);
  field("stateCode", "chapter.location.edit", chapter.state_code, intent.stateCode);
  field("locality", "chapter.location.edit", chapter.locality, intent.locality);
  field("level", "chapter.level.edit", chapter.chapter_level, intent.level);

  // Each list moves as one: its column is written whole, so it is compared
  // whole. Read through the parser, so a stored entry the reader would drop
  // doesn't make every save look like an edit.
  field("links", "chapter.links.edit", readChapterLinks(chapter), intent.links, sameChapterLinks);
  field(
    "resources",
    "chapter.resources.edit",
    readChapterResources(chapter),
    intent.resources,
    sameChapterResources,
  );

  // Not a field: the key exists only once the upload has succeeded, so the
  // capability is required here and the bucket write happens after the check.
  changes.effect("chapter.logo.edit", intent.changingImages ?? false);

  return changes;
}

import { describe, expect, it } from "vitest";
import { designChanges, type DesignIntent } from "../../src/lib/chapters/designChanges";
import { plainTextToRichTextDoc } from "../../src/lib/richtext/schema";
import { readChapterLinks } from "@sortitionusa/accounts/chapters/links";
import type { ChapterRow } from "@sortitionusa/accounts/db/types";

const LOCATION = JSON.stringify(plainTextToRichTextDoc("The library, second floor"));

function chapterRow(overrides: Partial<ChapterRow> = {}): ChapterRow {
  return {
    id: "c1",
    slug: "dc",
    display_name: "DC",
    description: "A chapter",
    group_photo_key: null,
    timezone: "America/New_York",
    accepting_members: 1,
    requires_approval: 0,
    visibility: "public",
    meeting_location_doc: LOCATION,
    theme_accent_key: "teal",
    state_code: "DC",
    scope: "local",
    locality: "",
    chapter_level: "established",
    goal: "Local Meet Ups",
    google_calendar_id: null,
    cochair_1_user_id: null,
    cochair_1_name: "Dana Ruiz",
    cochair_2_user_id: null,
    cochair_2_name: "",
    links: "[]",
    status: "active",
    created_at: "now",
    updated_at: "now",
    ...overrides,
  };
}

/** A submission of the form exactly as it was rendered: nothing edited. */
function unchangedIntent(chapter: ChapterRow, overrides: Partial<DesignIntent> = {}): DesignIntent {
  return {
    description: chapter.description,
    meetingLocationDoc: chapter.meeting_location_doc,
    acceptingMembers: chapter.accepting_members === 1,
    requiresApproval: chapter.requires_approval === 1,
    visibility: chapter.visibility,
    themeAccentKey: chapter.theme_accent_key,
    timezone: chapter.timezone,
    stateCode: chapter.state_code,
    level: chapter.chapter_level,
    goal: chapter.goal,
    cochairs: { 1: { kind: "text", name: chapter.cochair_1_name }, 2: { kind: "none" } },
    links: readChapterLinks(chapter),
    replacingPhoto: false,
    ...overrides,
  };
}

function pending(chapter: ChapterRow, overrides: Partial<DesignIntent> = {}) {
  return designChanges(chapter, unchangedIntent(chapter, overrides)).pending();
}

describe("what the Design form's save asks permission for", () => {
  it("asks for nothing, and writes nothing, when nothing was edited", () => {
    // The whole point of the per-field check: the form posts every field on
    // every save, so a submission that alters none of them must not require
    // the capability for any of them.
    const { capabilities, update } = pending(chapterRow());

    expect(capabilities).toEqual([]);
    expect(update).toEqual({});
  });

  it("asks only for the capability of the field that changed", () => {
    expect(pending(chapterRow(), { themeAccentKey: "amber" })).toEqual({
      capabilities: ["chapter.theme.edit"],
      update: { themeAccentKey: "amber" },
    });

    expect(pending(chapterRow(), { visibility: "members_only" })).toEqual({
      capabilities: ["chapter.visibility.edit"],
      update: { visibility: "members_only" },
    });

    expect(pending(chapterRow(), { level: "leading" })).toEqual({
      capabilities: ["chapter.level.edit"],
      update: { level: "leading" },
    });

    expect(pending(chapterRow(), { stateCode: "MD" })).toEqual({
      capabilities: ["chapter.state.edit"],
      update: { stateCode: "MD" },
    });

    // Taking a chapter off the map is the same field moving, not a field
    // being left alone: "" is a value here, and it needs the same capability.
    expect(pending(chapterRow(), { stateCode: "" })).toEqual({
      capabilities: ["chapter.state.edit"],
      update: { stateCode: "" },
    });

    expect(pending(chapterRow(), { timezone: "America/Denver" })).toEqual({
      capabilities: ["chapter.timezone.edit"],
      update: { timezone: "America/Denver" },
    });
  });

  it("names a capability once however many of its fields moved", () => {
    const { capabilities, update } = pending(chapterRow(), {
      description: "Rewritten",
      goal: "Deliberation",
    });

    expect(capabilities).toEqual(["chapter.content.edit"]);
    expect(update).toEqual({ description: "Rewritten", goal: "Deliberation" });
  });

  it("accumulates the capabilities of everything that did change", () => {
    const { capabilities, update } = pending(chapterRow(), {
      description: "Rewritten",
      visibility: "members_only",
      replacingPhoto: true,
    });

    expect(capabilities.sort()).toEqual(
      ["chapter.content.edit", "chapter.photo.manage", "chapter.visibility.edit"].sort(),
    );
    // The photo contributes a capability and no field: its key doesn't exist
    // until the upload the check permits has actually happened.
    expect(update).toEqual({ description: "Rewritten", visibility: "members_only" });
  });

  it("reads the 0/1 membership columns as booleans", () => {
    // Comparing the intent's `true` against the column's `1` would make every
    // save look like it toggled both settings, and demand the capability for
    // a switch nobody touched.
    expect(pending(chapterRow({ accepting_members: 1, requires_approval: 0 }))).toEqual({
      capabilities: [],
      update: {},
    });

    expect(pending(chapterRow(), { requiresApproval: true })).toEqual({
      capabilities: ["chapter.membership.settings.edit"],
      update: { requiresApproval: true },
    });
  });

  it("does not count a meeting location that only re-serialized as edited", () => {
    // The editor round-trips the document through the parser, so an untouched
    // location comes back as a string that may differ from the column while
    // saying the same thing. Charging for that would make every save need
    // chapter.content.edit.
    const chapter = chapterRow({ meeting_location_doc: `  ${LOCATION}\n` });
    const reserialized = JSON.stringify(JSON.parse(LOCATION));

    expect(pending(chapter, { meetingLocationDoc: reserialized })).toEqual({
      capabilities: [],
      update: {},
    });
  });

  it("counts a genuinely edited meeting location as content", () => {
    const edited = JSON.stringify(plainTextToRichTextDoc("The community centre"));
    const { capabilities, update } = pending(chapterRow(), { meetingLocationDoc: edited });

    expect(capabilities).toEqual(["chapter.content.edit"]);
    expect(update).toEqual({ meetingLocationDoc: edited });
  });

  it("leaves the location alone when the form submitted none", () => {
    // The no-JS path's answer for "the textarea came back as rendered".
    expect(pending(chapterRow(), { meetingLocationDoc: undefined })).toEqual({
      capabilities: [],
      update: {},
    });
  });

  it("writes both co-chair slots whole when either one moved", () => {
    const chapter = chapterRow();
    const { capabilities, update } = pending(chapter, {
      cochairs: { 1: { kind: "text", name: "Dana Ruiz" }, 2: { kind: "member", userId: "u9" } },
    });

    expect(capabilities).toEqual(["chapter.cochairs.assign"]);
    // Both slots: the database writes a slot's two columns together, so the
    // update carries the pair the diff compared.
    expect(update.cochairs).toEqual({
      1: { kind: "text", name: "Dana Ruiz" },
      2: { kind: "member", userId: "u9" },
    });
  });

  it("does not count co-chairs as edited when both slots say the same thing", () => {
    const chapter = chapterRow({ cochair_1_user_id: "u9", cochair_1_name: "" });
    expect(
      pending(chapter, {
        cochairs: { 1: { kind: "member", userId: "u9" }, 2: { kind: "none" } },
      }),
    ).toEqual({ capabilities: [], update: {} });
  });
});

/**
 * The level is the one field on this form that isn't rendered as an input for
 * everyone who can open the form, so it is the one field whose *absence* has
 * to mean something. `undefined` is "the control was never rendered", which is
 * what a reader without chapter.level.edit posts.
 *
 * The failure this guards is specific and would have shipped: were an absent
 * field read as a value, it would compare unequal to whatever the chapter's
 * level is and quietly demand chapter.level.edit — so every chapter admin
 * saving a description would be 403'd by a control they were never shown.
 */
describe("a Design form that didn't offer the level", () => {
  it("asks for nothing and writes nothing when the level is absent", () => {
    const chapter = chapterRow({ chapter_level: "leading" });

    expect(pending(chapter, { level: undefined })).toEqual({ capabilities: [], update: {} });
  });

  it("still charges for the other fields the same submission changed", () => {
    const chapter = chapterRow({ chapter_level: "leading" });

    expect(pending(chapter, { level: undefined, description: "Rewritten" })).toEqual({
      capabilities: ["chapter.content.edit"],
      update: { description: "Rewritten" },
    });
  });

  it("charges for the level when the submission does carry one that differs", () => {
    // The forged case: someone without the capability posting the field
    // anyway. It is not special-cased — the diff sees a change, asks for
    // chapter.level.edit, and the wrapper refuses them.
    const chapter = chapterRow({ chapter_level: "leading" });

    expect(pending(chapter, { level: "starting" })).toEqual({
      capabilities: ["chapter.level.edit"],
      update: { level: "starting" },
    });
  });

  it("charges nothing for a submitted level that matches what is stored", () => {
    const chapter = chapterRow({ chapter_level: "leading" });

    expect(pending(chapter, { level: "leading" })).toEqual({ capabilities: [], update: {} });
  });

  it("asks for chapter.links.edit when a link is added, and writes the whole list", () => {
    const signal = {
      kind: "signal",
      url: "https://signal.group/#abc",
      label: "",
      membersOnly: true,
    } as const;
    expect(pending(chapterRow(), { links: [signal] })).toEqual({
      capabilities: ["chapter.links.edit"],
      update: { links: [signal] },
    });
  });

  it("counts making a link public as an edit to the links", () => {
    const signal = {
      kind: "signal",
      url: "https://signal.group/#abc",
      label: "",
      membersOnly: true,
    } as const;
    const chapter = chapterRow({ links: JSON.stringify([signal]) });

    expect(pending(chapter)).toEqual({ capabilities: [], update: {} });
    expect(pending(chapter, { links: [{ ...signal, membersOnly: false }] }).capabilities).toEqual([
      "chapter.links.edit",
    ]);
  });
});

import { describe, expect, it } from "vitest";
import { designChanges, type DesignIntent } from "../../src/lib/chapters/designChanges";
import { readChapterLinks } from "@sortitionusa/accounts/chapters/links";
import { readChapterResources } from "@sortitionusa/accounts/chapters/resources";
import type { ChapterRow } from "@sortitionusa/accounts/db/types";
import { chapterRow } from "../helpers/rows";

/** Every section's form at once, exactly as it was rendered: nothing edited. */
function unchangedIntent(chapter: ChapterRow, overrides: Partial<DesignIntent> = {}): DesignIntent {
  return {
    displayName: chapter.display_name,
    description: chapter.description,
    website: chapter.website,
    membership: chapter.membership,
    resources: readChapterResources(chapter),
    acceptingMembers: chapter.accepting_members === 1,
    requiresApproval: chapter.requires_approval === 1,
    themeAccentKey: chapter.theme_accent_key,
    timezone: chapter.timezone,
    scope: chapter.scope,
    stateCode: chapter.state_code,
    locality: chapter.locality,
    level: chapter.chapter_level,
    links: readChapterLinks(chapter),
    changingImages: false,
    ...overrides,
  };
}

function pending(chapter: ChapterRow, overrides: Partial<DesignIntent> = {}) {
  return designChanges(chapter, unchangedIntent(chapter, overrides)).pending();
}

describe("what a save of the admin page asks permission for", () => {
  it("asks for nothing, and writes nothing, when nothing was edited", () => {
    // The whole point of the per-field check: a form posts every field it has on
    // every save, so a submission that alters none of them must not require
    // the capability for any of them.
    const { capabilities, update } = pending(chapterRow());

    expect(capabilities).toEqual([]);
    expect(update).toEqual({});
  });

  it("reads plain text and the document the editor makes of it as the same", () => {
    const doc = '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Ours"}]}]}';

    expect(pending(chapterRow({ description: "Ours" }), { description: doc }).capabilities).toEqual([]);
  });

  it("asks only for the capability of the field that changed", () => {
    expect(pending(chapterRow(), { themeAccentKey: "amber" })).toEqual({
      capabilities: ["chapter.theme.edit"],
      update: { themeAccentKey: "amber" },
    });

    expect(pending(chapterRow(), { acceptingMembers: false })).toEqual({
      capabilities: ["chapter.membership.settings.edit"],
      update: { acceptingMembers: false },
    });

    expect(pending(chapterRow(), { level: "leading" })).toEqual({
      capabilities: ["chapter.level.edit"],
      update: { level: "leading" },
    });

    expect(pending(chapterRow(), { stateCode: "MD" })).toEqual({
      capabilities: ["chapter.location.edit"],
      update: { stateCode: "MD" },
    });

    // Taking a chapter off the map is the same field moving, not a field
    // being left alone: "" is a value here, and it needs the same capability.
    expect(pending(chapterRow(), { stateCode: "" })).toEqual({
      capabilities: ["chapter.location.edit"],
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
      membership: "Come along",
      website: "https://dc.example/",
    });

    expect(capabilities).toEqual(["chapter.content.edit"]);
    expect(update).toEqual({
      description: "Rewritten",
      membership: "Come along",
      website: "https://dc.example/",
    });
  });

  it("accumulates the capabilities of everything that did change", () => {
    const { capabilities, update } = pending(chapterRow(), {
      description: "Rewritten",
      timezone: "America/Denver",
      changingImages: true,
    });

    expect(capabilities.sort()).toEqual(
      ["chapter.content.edit", "chapter.logo.edit", "chapter.timezone.edit"].sort(),
    );
    // The logo contributes a capability and no field: its key doesn't exist
    // until the upload the check permits has actually happened.
    expect(update).toEqual({ description: "Rewritten", timezone: "America/Denver" });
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

  it("asks for nothing, and writes nothing, for fields another section has", () => {
    // Each section posts its own fields alone, so the rest arrive as
    // undefined: "not offered", never a blank to write.
    expect(designChanges(chapterRow({ membership: "Ours" }), {}).pending()).toEqual({
      capabilities: [],
      update: {},
    });
  });

  it("asks for the name's own capability, and the organization's for the rest of where a chapter is", () => {
    expect(pending(chapterRow(), { displayName: "Greater DC" })).toEqual({
      capabilities: ["chapter.name.edit"],
      update: { displayName: "Greater DC" },
    });
    expect(pending(chapterRow(), { scope: "state", locality: "Georgetown" })).toEqual({
      capabilities: ["chapter.location.edit"],
      update: { scope: "state", locality: "Georgetown" },
    });
  });

  it("writes the resources whole, and only when they say something else", () => {
    const resource = { url: "https://example.org/notes", description: "Meeting notes" };
    const chapter = chapterRow({ resources: JSON.stringify([resource]) });

    expect(pending(chapter)).toEqual({ capabilities: [], update: {} });
    expect(pending(chapter, { resources: [] })).toEqual({
      capabilities: ["chapter.resources.edit"],
      update: { resources: [] },
    });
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
describe("a form that didn't offer the level", () => {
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

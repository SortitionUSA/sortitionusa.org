import { describe, expect, it } from "vitest";
import {
  MAX_RESOURCES,
  parseResourceSubmission,
  readChapterResources,
  serializeChapterResources,
} from "@sortitionusa/accounts/chapters/resources";
import { chapterRow } from "../helpers/rows";

const NOTES = { url: "https://example.org/notes", description: "Meeting notes" };

describe("the resources an admin's rows ask for", () => {
  it("pairs the two columns, and drops rows left empty", () => {
    expect(parseResourceSubmission(["example.org/notes", "", " "], [" Meeting notes ", "", ""])).toEqual({
      ok: true,
      resources: [NOTES],
    });
  });

  it("refuses half a row, rather than lose what was typed", () => {
    expect(parseResourceSubmission([NOTES.url], [""]).ok).toBe(false);
    expect(parseResourceSubmission([""], ["Meeting notes"]).ok).toBe(false);
  });

  it("refuses a link that isn't https, since it becomes an href", () => {
    expect(parseResourceSubmission(["javascript:alert(1)"], ["Notes"]).ok).toBe(false);
    expect(parseResourceSubmission(["http://example.org"], ["Notes"]).ok).toBe(false);
  });

  it("refuses more than a chapter can list", () => {
    const rows = Array.from({ length: MAX_RESOURCES + 1 }, (_, i) => i);
    const submit = (count: number) =>
      parseResourceSubmission(
        rows.slice(0, count).map((i) => `https://example.org/${i}`),
        rows.slice(0, count).map((i) => `Resource ${i}`),
      );
    expect(submit(MAX_RESOURCES).ok).toBe(true);
    expect(submit(MAX_RESOURCES + 1).ok).toBe(false);
  });
});

describe("the resources a chapter's row holds", () => {
  const read = (resources: string) => readChapterResources(chapterRow({ resources }));

  it("reads back what was written", () => {
    expect(read(serializeChapterResources([NOTES]))).toEqual([NOTES]);
  });

  it("drops an entry that could not have been saved, and keeps the rest", () => {
    expect(
      read(
        JSON.stringify([{ url: "javascript:alert(1)", description: "No" }, null, { url: NOTES.url }, NOTES]),
      ),
    ).toEqual([NOTES]);
  });

  it("reads anything but a list as none", () => {
    expect(read("not json")).toEqual([]);
    expect(read("{}")).toEqual([]);
  });
});

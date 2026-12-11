import { describe, expect, it } from "vitest";
import { chapterAddress, isChapterAddress } from "../../src/lib/chapters/address";

const ORIGIN = "https://dc.sortitionusa.org";

describe("typing a chapter's address to delete it", () => {
  it("accepts the whole address, with or without what a copied one carries", () => {
    for (const typed of [chapterAddress(ORIGIN), " DC.sortitionusa.org ", `${ORIGIN}/`]) {
      expect(isChapterAddress(typed, ORIGIN), typed).toBe(true);
    }
  });

  it("refuses anything less, or another chapter's", () => {
    for (const typed of ["", "dc", "sortitionusa.org", "sf.sortitionusa.org", `${ORIGIN}/admin`]) {
      expect(isChapterAddress(typed, ORIGIN), typed).toBe(false);
    }
  });
});

import { describe, expect, it } from "vitest";
import { chapterLocation, membershipText } from "@sortitionusa/accounts/chapters/membershipText";
import { richTextToPlainText } from "@sortitionusa/astro/richtext/document";
import { chapterRow } from "../helpers/rows";

describe("where a chapter is", () => {
  it("names a local chapter's place and state, and a state chapter's state alone", () => {
    expect(chapterLocation(chapterRow({ locality: "Berkeley", state_code: "CA" }))).toBe(
      "Berkeley, California",
    );
    expect(chapterLocation(chapterRow({ scope: "state", locality: "Berkeley", state_code: "CA" }))).toBe(
      "California",
    );
    expect(chapterLocation(chapterRow({ locality: " ", state_code: "" }))).toBeNull();
  });
});

describe("why to join a chapter", () => {
  const words = (chapter: Parameters<typeof membershipText>[0]) =>
    richTextToPlainText(membershipText(chapter));

  it("is the chapter's own words when it wrote some", () => {
    expect(words(chapterRow({ membership: " Meet us monthly. " }))).toBe("Meet us monthly.");
  });

  it("names its place otherwise, or the chapter itself when it has none", () => {
    expect(words(chapterRow({ scope: "state", state_code: "CA" }))).toBe(
      "Sign up to help bring sortition to California.",
    );
    expect(words(chapterRow({ scope: "state", state_code: "DC" }))).toMatch(/ D\.C\.$/);
    expect(words(chapterRow({ display_name: "Cascadia", state_code: "" }))).toBe(
      "Sign up to help bring sortition to Cascadia.",
    );
  });
});

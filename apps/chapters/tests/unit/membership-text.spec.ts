import { describe, expect, it } from "vitest";
import { chapterLocation, membershipText } from "@sortitionusa/accounts/chapters/membershipText";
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
  it("is the chapter's own words when it wrote some", () => {
    expect(membershipText(chapterRow({ membership: " Meet us monthly. " }))).toBe("Meet us monthly.");
  });

  it("names its place otherwise, or the chapter itself when it has none", () => {
    expect(membershipText(chapterRow({ scope: "state", state_code: "CA" }))).toBe(
      "Sign up to help bring sortition to California.",
    );
    expect(membershipText(chapterRow({ scope: "state", state_code: "DC" }))).toMatch(/ D\.C\.$/);
    expect(membershipText(chapterRow({ display_name: "Cascadia", state_code: "" }))).toBe(
      "Sign up to help bring sortition to Cascadia.",
    );
  });
});

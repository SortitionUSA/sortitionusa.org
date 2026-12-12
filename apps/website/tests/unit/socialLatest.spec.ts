import { describe, expect, it } from "vitest";
import { ago, readsAccount } from "../../src/lib/socialLatest";

describe("how long ago a channel posted", () => {
  const now = new Date("2026-12-06T12:00:00Z");
  const before = (days: number) => new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

  it.each([
    [0, "today"],
    [1, "yesterday"],
    [4, "4 days ago"],
    [7, "last week"],
    [20, "2 weeks ago"],
    [45, "last month"],
    [200, "6 months ago"],
    [800, "2 years ago"],
  ])("%i days before is %s", (days, words) => {
    expect(ago(before(days), now)).toBe(words);
  });

  it("calls a date a little ahead of the clock today", () => {
    expect(ago(new Date(now.getTime() + 60 * 1000), now)).toBe("today");
  });
});

describe("whether a channel's saved address is the account its feed reads", () => {
  it.each([
    ["bluesky", "https://bsky.app/profile/sortitionusa.bsky.social", true],
    ["bluesky", "https://bsky.app/profile/sortitionusa.bsky.social/", true],
    ["bluesky", "https://bsky.app/profile/someone.bsky.social", false],
    ["youtube", "https://www.youtube.com/@sortitionusa", true],
    ["youtube", "https://youtube.com/@SortitionUSA", true],
    ["youtube", "https://www.youtube.com/@someoneelse", false],
    ["substack", "https://sortitionusa.substack.com/", true],
    ["substack", "https://newname.substack.com", false],
    ["tiktok", "https://www.tiktok.com/@sortitionusa", false],
  ] as const)("%s at %s: %s", (kind, href, reads) => {
    expect(readsAccount(kind, href)).toBe(reads);
  });
});

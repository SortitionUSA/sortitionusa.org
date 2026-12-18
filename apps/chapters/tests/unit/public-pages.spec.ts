import { describe, expect, it } from "vitest";
import { isNonPageRequest } from "../../src/lib/chapters/publicPages";
import { canonicalPath } from "@sortitionusa/accounts/tenant/paths";

describe("isNonPageRequest", () => {
  it("names what answers for itself, and no page whose name merely begins like it", () => {
    for (const path of ["/api", "/api/auth/sso", "/media/chapters/dc/a.png", "/_actions/x", "/_image"]) {
      expect(isNonPageRequest(path), path).toBe(true);
    }
    for (const path of ["/", "/members", "/settings", "/_imagegallery", "/apifoo", "/media-kit"]) {
      expect(isNonPageRequest(path), path).toBe(false);
    }
  });
});

describe("canonicalPath", () => {
  it("strips trailing slashes but keeps the root", () => {
    expect(canonicalPath("/about/")).toBe("/about");
    expect(canonicalPath("/about//")).toBe("/about");
    expect(canonicalPath("/about")).toBe("/about");
    expect(canonicalPath("/")).toBe("/");
  });

  it("reads a path of nothing but slashes as the root", () => {
    expect(canonicalPath("//")).toBe("/");
    expect(canonicalPath("")).toBe("/");
  });
});

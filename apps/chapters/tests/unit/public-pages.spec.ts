import { describe, expect, it } from "vitest";
import {
  ANONYMOUS_CHAPTER_PAGES,
  CHAPTER_NAV,
  CHAPTER_PUBLIC_PATHS,
  requiresChapterAccess,
} from "../../src/lib/chapters/publicPages";
import { canonicalPath } from "@sortitionusa/accounts/tenant/paths";

describe("requiresChapterAccess", () => {
  it("closes every page the nav advertises", () => {
    for (const path of CHAPTER_PUBLIC_PATHS) {
      expect(requiresChapterAccess(path), path).toBe(true);
    }
  });

  /*
   * Regression: the gate used to be `CHAPTER_PUBLIC_PATHS.has(url.pathname)`.
   * Astro's `trailingSlash` default is "ignore", so /about and /about/ both
   * render the page and nothing redirects between them — which meant a
   * members-only chapter served its About, Events and Location pages to
   * anyone who appended a slash.
   */
  it("closes the spellings that render the same page", () => {
    for (const item of CHAPTER_NAV) {
      expect(requiresChapterAccess(`${item.href}/`), `${item.href}/`).toBe(true);
      expect(requiresChapterAccess(`${item.href}//`), `${item.href}//`).toBe(true);
    }
  });

  /*
   * The point of the inversion. A page nobody has thought about is closed,
   * where the old allowlist left it open — so this is the case that used to
   * be a hole waiting for the next page to be added.
   */
  it("closes a page nobody has listed anywhere", () => {
    for (const path of ["/team", "/newsletter", "/account", "/admin", "/admin/design"]) {
      expect(requiresChapterAccess(path), path).toBe(true);
    }
  });

  it("leaves open the pages that are how someone stops being anonymous", () => {
    for (const path of ANONYMOUS_CHAPTER_PAGES) {
      expect(requiresChapterAccess(path), path).toBe(false);
      // …in either spelling, or the gate sends a visitor to a /login it has
      // itself closed and the browser volleys until it gives up.
      expect(requiresChapterAccess(`${path}/`), `${path}/`).toBe(false);
    }
  });

  /*
   * The direction that matters. A non-page this misses is merely gated —
   * annoying, safe. A *page* that matched would skip the gate entirely, and
   * `/_image` is the root with no trailing slash to protect it: Astro invokes
   * it as `/_image?href=…`, so a `startsWith("/_image")` test would have let
   * a page called /_imagegallery out of a closed chapter.
   */
  it("closes a page whose name merely begins like a non-page root", () => {
    for (const path of ["/_imagegallery", "/apifoo", "/media-kit", "/_astrology"]) {
      expect(requiresChapterAccess(path), path).toBe(true);
    }
  });

  it("leaves the requests that authorize themselves alone", () => {
    // Each of these has its own rule, and all of them are reached without a
    // session: the SSO landing is what *creates* one, and a calendar feed is
    // fetched by Google with no cookie at all.
    for (const path of [
      "/api/auth/sso",
      "/api/auth/verify",
      "/api/events/abc/ics",
      "/media/content/chapter-x/photo.jpg",
      "/_actions/events.create",
      "/_astro/index.abc123.css",
      // pathname only — the query never reaches here.
      "/_image",
      "/api",
      "/api/",
    ]) {
      expect(requiresChapterAccess(path), path).toBe(false);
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

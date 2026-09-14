import { describe, expect, it } from "vitest";
import { CHAPTER_NAV, CHAPTER_PUBLIC_PATHS, isChapterPublicPath } from "../../src/lib/chapters/publicPages";

describe("isChapterPublicPath", () => {
  it("matches every path in the set", () => {
    for (const path of CHAPTER_PUBLIC_PATHS) {
      expect(isChapterPublicPath(path), path).toBe(true);
    }
  });

  /*
   * Regression: the gate used to be `CHAPTER_PUBLIC_PATHS.has(url.pathname)`.
   * Astro's `trailingSlash` default is "ignore", so /about and /about/ both
   * render the page and nothing redirects between them — which meant a
   * members-only chapter served its About, Events and Location pages to
   * anyone who appended a slash.
   */
  it("matches a trailing slash, which renders the same page", () => {
    for (const item of CHAPTER_NAV) {
      expect(isChapterPublicPath(`${item.href}/`), `${item.href}/`).toBe(true);
      expect(isChapterPublicPath(`${item.href}//`), `${item.href}//`).toBe(true);
    }
  });

  it("still matches the root, whose trailing slash is its whole path", () => {
    expect(isChapterPublicPath("/")).toBe(true);
  });

  it("doesn't match anything else", () => {
    for (const path of ["/admin", "/account", "/aboutus", "/about/extra", "/api/events/x/ics"]) {
      expect(isChapterPublicPath(path), path).toBe(false);
    }
  });

  it("reads a path of nothing but slashes as the root", () => {
    // Stripping "//" leaves "", which is the root rather than a path of its
    // own. It is answered as public — and so gated on a members-only chapter
    // — because the two ways to be wrong here are not equal: a stray value
    // treated as public costs a redirect, and one treated as private serves
    // the page. (Astro 301s these before they reach a route, so this is the
    // belt rather than the braces.)
    expect(isChapterPublicPath("//")).toBe(true);
    expect(isChapterPublicPath("")).toBe(true);
  });
});

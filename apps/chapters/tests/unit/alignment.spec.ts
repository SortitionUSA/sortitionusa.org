import { describe, expect, it } from "vitest";
import { shouldAlign } from "@sortitionusa/accounts/auth/alignmentPolicy";
import { crossHostScheme, safeReturnPath } from "@sortitionusa/accounts/tenant/returnPath";

const NOW = 1_700_000_000;
const HOUR = 3600;

function align(overrides: Partial<Parameters<typeof shouldAlign>[0]> = {}) {
  return shouldAlign({
    hint: null,
    localStamp: null,
    hasSession: false,
    maxAgeSeconds: 24 * HOUR,
    now: NOW,
    ...overrides,
  });
}

describe("a chapter aligns only when the accounts host has news for it", () => {
  it("leaves a browser that has never authenticated alone", () => {
    // The common case for public pages and crawlers: no hint, no session,
    // nothing to sync. Bouncing here would route anonymous traffic through
    // the accounts host for nothing.
    expect(align()).toBe(false);
    expect(align({ localStamp: NOW - 10 * HOUR })).toBe(false);
  });

  it("aligns on the first visit after a login on the accounts host", () => {
    expect(align({ hint: NOW - 60 })).toBe(true);
  });

  it("stops once the chapter has recorded that it looked", () => {
    expect(align({ hint: NOW - 600, localStamp: NOW - 300 })).toBe(false);
  });

  it("aligns again after a later event on the accounts host", () => {
    // Same comparison carries a logout across as a login does: the chapter
    // only knows that something happened, and asks.
    expect(align({ hint: NOW - 60, localStamp: NOW - 300 })).toBe(true);
  });

  it("re-checks a session whose hint cookie has gone missing", () => {
    // Sessions here only ever come from an alignment, so a hint existed once.
    // Its absence means the browser dropped it, not that nobody ever signed
    // in — and the session now has nothing vouching for it.
    expect(align({ hint: null, localStamp: NOW - 60, hasSession: true })).toBe(true);
  });

  it("re-checks a session that has gone too long without one", () => {
    // The backstop for a global session that lapsed or was revoked without
    // any logout to stamp a hint.
    const stale = { hint: NOW - 40 * HOUR, localStamp: NOW - 25 * HOUR, hasSession: true };
    expect(align(stale)).toBe(true);
    expect(align({ ...stale, maxAgeSeconds: 48 * HOUR })).toBe(false);
    // Admin pages carry a shorter leash.
    expect(align({ ...stale, localStamp: NOW - 2 * HOUR, maxAgeSeconds: HOUR })).toBe(true);
  });

  it("doesn't put a signed-out chapter on the max-age treadmill", () => {
    // Nothing to correct, and a login on the accounts host would stamp a hint
    // and be noticed anyway.
    expect(align({ hint: NOW - 40 * HOUR, localStamp: NOW - 25 * HOUR, hasSession: false })).toBe(false);
  });
});

describe("return paths can't leave the host we resolved", () => {
  it("keeps ordinary paths", () => {
    expect(safeReturnPath("/admin/design?tab=2")).toBe("/admin/design?tab=2");
  });

  it("rejects anything that could reach another origin", () => {
    // "//host" and "/\host" are both protocol-relative URLs to browsers, and
    // are the reason this can't just be a startsWith("/") check.
    for (const hostile of [
      "//evil.example",
      "/\\evil.example",
      "https://evil.example/x",
      "http://evil.example",
      "javascript:alert(1)",
      "/admin\nLocation: https://evil.example",
      "admin",
      "",
      null,
      undefined,
    ]) {
      expect(safeReturnPath(hostile), String(hostile)).toBe("/");
    }
  });

  it("rejects the characters a URL parser removes before it resolves anything", () => {
    // Regression: tab used to pass this. The parser strips ASCII tab, CR and
    // LF from its input, and trims C0 controls and space from either end, all
    // *before* resolving against the base — so a path holding a tab parses as
    // the protocol-relative "//evil.example" and lands off-origin despite
    // starting with a single slash. Tab also survives an HTTP header value,
    // unlike CR/LF, so it reached the Location header intact.
    const base = "https://dc.sortitionusa.org";
    const hostile = ["/\u0009/evil.example", "/\u0009\\evil.example", " //evil.example", "//evil.example"];

    for (const path of hostile) {
      // Each of these really does leave the origin if it gets through...
      expect(new URL(path, base).origin, JSON.stringify(path)).not.toBe(base);
      // ...and none of them do.
      expect(safeReturnPath(path), JSON.stringify(path)).toBe("/");
    }
  });

  it("still allows the paths the app actually redirects to", () => {
    for (const path of ["/", "/admin", "/admin/design", "/location", "/members", "/a%20b"]) {
      expect(safeReturnPath(path), path).toBe(path);
    }
  });
});

describe("cross-host URLs", () => {
  it("are https on every root domain but a local one, whatever the request claims", () => {
    // A static-assets binding sits in front of the Worker, and the request
    // that reaches it has been through an internal hop: it arrives as http://
    // even when the browser asked for https. Believing it would email login
    // links over http, break the alignment redirects, and declare a
    // form-action that blocks our own login POST. So the scheme follows the
    // configured root domain, which only the dev servers' puts under
    // `.localhost`.
    for (const root of ["sortitionusa.org", "sortitionusa.dev", "sortitionusa-previews.dev"]) {
      expect(crossHostScheme(root), root).toBe("https:");
    }
    // The dev servers' root and the e2e suite's.
    expect(crossHostScheme("sortitionusa.localhost")).toBe("http:");
    expect(crossHostScheme("sortitionusa-test.localhost")).toBe("http:");
    // A label merely spelled like it is not under it.
    expect(crossHostScheme("evil-localhost")).toBe("https:");
  });
});

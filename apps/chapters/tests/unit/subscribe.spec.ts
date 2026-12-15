import { describe, expect, it } from "vitest";
import {
  PUBLIC_FEED_PATH,
  feedLinks,
  googleCalendarSubscribeUrl,
  personalFeedPath,
  webcalUrl,
} from "../../src/lib/events/subscribe";

describe("webcalUrl", () => {
  it("swaps the scheme and keeps the host", () => {
    expect(webcalUrl("https://dc.sortitionusa.org", PUBLIC_FEED_PATH)).toBe(
      "webcal://dc.sortitionusa.org/api/events/feed.ics",
    );
  });

  it("keeps a non-default port", () => {
    // The dev server puts every tenant on one non-default port. A webcal URL
    // that dropped it would point at a server that isn't there — the same
    // reason siblingOrigin carries the port.
    expect(webcalUrl("http://dc.sortitionusa.localhost:4321", PUBLIC_FEED_PATH)).toBe(
      "webcal://dc.sortitionusa.localhost:4321/api/events/feed.ics",
    );
  });
});

describe("googleCalendarSubscribeUrl", () => {
  it("passes the webcal URL as an encoded cid", () => {
    const url = googleCalendarSubscribeUrl("webcal://dc.sortitionusa.org/api/events/feed.ics");
    expect(url).toBe(
      "https://calendar.google.com/calendar/r?cid=webcal%3A%2F%2Fdc.sortitionusa.org%2Fapi%2Fevents%2Ffeed.ics",
    );
  });

  it("hands Google a webcal URL, which is what makes it a subscription", () => {
    // Google imports an https feed once and follows a webcal one. Getting
    // this wrong produces a calendar that looks right on the day it is added
    // and silently stops updating — so it is pinned rather than assumed.
    const { google } = feedLinks("https://dc.sortitionusa.org", PUBLIC_FEED_PATH);
    expect(decodeURIComponent(new URL(google).searchParams.get("cid")!)).toMatch(/^webcal:\/\//);
  });
});

describe("personalFeedPath", () => {
  it("puts the token in the path, before the extension", () => {
    expect(personalFeedPath("abc123")).toBe("/api/events/feed/abc123.ics");
  });

  it("encodes a token that would otherwise change the path", () => {
    // generateToken is hex, so this can't arise today — it is pinned because
    // the day it can, a token escaping its segment is a routing bug that
    // reads as a 404 rather than as an injection.
    expect(personalFeedPath("a/b")).toBe("/api/events/feed/a%2Fb.ics");
  });
});

describe("feedLinks", () => {
  it("offers the same feed three ways", () => {
    const links = feedLinks("https://dc.sortitionusa.org", "/api/events/feed/tok.ics");
    expect(links.https).toBe("https://dc.sortitionusa.org/api/events/feed/tok.ics");
    expect(links.webcal).toBe("webcal://dc.sortitionusa.org/api/events/feed/tok.ics");
    expect(links.google).toContain(encodeURIComponent(links.webcal));
  });
});

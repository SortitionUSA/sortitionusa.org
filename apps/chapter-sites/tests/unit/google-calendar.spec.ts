import { afterEach, describe, expect, it, vi } from "vitest";
import {
  googleCalendarAddUrl,
  googleCalendarAgendaEmbedUrl,
  googleCalendarEmbedUrl,
  googleCalendarIcsUrl,
  googleCalendarWebcalUrl,
  parseGoogleCalendarInput,
  verifyGoogleCalendarReachable,
} from "../../src/lib/events/googleCalendar";

const GROUP_ID = "abc123def@group.calendar.google.com";
const PRIMARY_ID = "chapter@gmail.com";

describe("parseGoogleCalendarInput", () => {
  it("accepts a bare calendar id", () => {
    expect(parseGoogleCalendarInput(GROUP_ID)).toBe(GROUP_ID);
  });

  it("accepts a bare email for a primary calendar", () => {
    expect(parseGoogleCalendarInput(PRIMARY_ID)).toBe(PRIMARY_ID);
  });

  it("trims surrounding whitespace", () => {
    expect(parseGoogleCalendarInput(`  ${GROUP_ID}  `)).toBe(GROUP_ID);
  });

  it("reads the src= param off an embed link", () => {
    const link = `https://calendar.google.com/calendar/embed?src=${encodeURIComponent(GROUP_ID)}&ctz=America%2FNew_York`;
    expect(parseGoogleCalendarInput(link)).toBe(GROUP_ID);
  });

  it("decodes a cid= share link's base64", () => {
    const cid = btoa(GROUP_ID);
    const link = `https://calendar.google.com/calendar/u/0?cid=${encodeURIComponent(cid)}`;
    expect(parseGoogleCalendarInput(link)).toBe(GROUP_ID);
  });

  it("decodes a cid= that's missing its base64 padding", () => {
    const cid = btoa(GROUP_ID).replace(/=+$/, "");
    const link = `https://calendar.google.com/calendar/u/0?cid=${encodeURIComponent(cid)}`;
    expect(parseGoogleCalendarInput(link)).toBe(GROUP_ID);
  });

  it("decodes a cid= using the URL-safe base64 alphabet", () => {
    const cid = btoa(GROUP_ID).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    const link = `https://calendar.google.com/calendar/u/0?cid=${encodeURIComponent(cid)}`;
    expect(parseGoogleCalendarInput(link)).toBe(GROUP_ID);
  });

  it("reads the id out of a public ics feed URL", () => {
    const link = `https://calendar.google.com/calendar/ical/${encodeURIComponent(GROUP_ID)}/public/basic.ics`;
    expect(parseGoogleCalendarInput(link)).toBe(GROUP_ID);
  });

  it("rejects plain garbage", () => {
    expect(parseGoogleCalendarInput("not a calendar")).toBeNull();
  });

  it("rejects an empty string", () => {
    expect(parseGoogleCalendarInput("")).toBeNull();
  });

  it("rejects a URL with no recognizable calendar id", () => {
    expect(parseGoogleCalendarInput("https://example.com/some/other/page")).toBeNull();
  });

  it("rejects a cid= that decodes to garbage rather than an id", () => {
    const link = `https://calendar.google.com/calendar/u/0?cid=${encodeURIComponent(btoa("not an id"))}`;
    expect(parseGoogleCalendarInput(link)).toBeNull();
  });
});

describe("the URL builders", () => {
  it("build the ics feed URL from the raw id, encoded", () => {
    expect(googleCalendarIcsUrl(GROUP_ID)).toBe(
      `https://calendar.google.com/calendar/ical/${encodeURIComponent(GROUP_ID)}/public/basic.ics`,
    );
  });

  it("build a webcal URL for the same feed", () => {
    expect(googleCalendarWebcalUrl(GROUP_ID)).toBe(
      `webcal://calendar.google.com/calendar/ical/${encodeURIComponent(GROUP_ID)}/public/basic.ics`,
    );
  });

  it("build the add-calendar URL off cid=", () => {
    expect(googleCalendarAddUrl(GROUP_ID)).toBe(
      `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(GROUP_ID)}`,
    );
  });

  it("build the embed URL with the id and time zone", () => {
    const url = googleCalendarEmbedUrl(GROUP_ID, "America/New_York");
    const parsed = new URL(url);
    expect(parsed.origin + parsed.pathname).toBe("https://calendar.google.com/calendar/embed");
    expect(parsed.searchParams.get("src")).toBe(GROUP_ID);
    expect(parsed.searchParams.get("ctz")).toBe("America/New_York");
  });

  it("build the agenda embed URL on the given background, with Google's chrome off", () => {
    const parsed = new URL(googleCalendarAgendaEmbedUrl(GROUP_ID, "America/New_York", "#faf7f2"));
    expect(parsed.origin + parsed.pathname).toBe("https://calendar.google.com/calendar/embed");
    expect(parsed.searchParams.get("src")).toBe(GROUP_ID);
    expect(parsed.searchParams.get("ctz")).toBe("America/New_York");
    expect(parsed.searchParams.get("mode")).toBe("AGENDA");
    expect(parsed.searchParams.get("bgcolor")).toBe("#faf7f2");
    for (const chrome of ["showTitle", "showNav", "showPrint", "showTabs", "showCalendars"]) {
      expect(parsed.searchParams.get(chrome)).toBe("0");
    }
  });
});

describe("verifyGoogleCalendarReachable", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("is true for a 200 that actually looks like a calendar", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("BEGIN:VCALENDAR\r\nEND:VCALENDAR", { status: 200 })),
    );
    expect(await verifyGoogleCalendarReachable(GROUP_ID)).toBe(true);
  });

  it("is false for a calendar that isn't shared publicly", async () => {
    // What Google actually returns for a non-public calendar: a 404, not an
    // error — there is no account here to tell "doesn't exist" from "exists,
    // but not to you."
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("Not Found", { status: 404 })));
    expect(await verifyGoogleCalendarReachable(GROUP_ID)).toBe(false);
  });

  it("is false for a 200 that isn't actually a calendar", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("<html>nope</html>", { status: 200 })));
    expect(await verifyGoogleCalendarReachable(GROUP_ID)).toBe(false);
  });

  it("is false rather than throwing when the fetch itself fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network error")));
    expect(await verifyGoogleCalendarReachable(GROUP_ID)).toBe(false);
  });

  it("fetches the same URL the ics builder would build", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("BEGIN:VCALENDAR", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await verifyGoogleCalendarReachable(GROUP_ID);
    expect(fetchMock).toHaveBeenCalledWith(googleCalendarIcsUrl(GROUP_ID));
  });
});

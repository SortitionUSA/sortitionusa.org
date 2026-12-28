import { afterEach, describe, expect, it, vi } from "vitest";
import { findLumaCalendarId, lumaCalendarEmbedUrl, parseLumaCalendarInput } from "../../src/lib/events/luma";

const ID = "cal-JTdFQadEz0AOxyV";

describe("parseLumaCalendarInput", () => {
  it.each([
    ["the id", ` ${ID} `],
    ["an embed link", `https://luma.com/embed/calendar/${ID}/events?lt=light`],
    ["a calendar link", `https://luma.com/calendar/${ID}`],
    ["an address at Luma's old host", `https://lu.ma/embed/calendar/${ID}/events`],
    [
      "the embed code",
      `<iframe src="https://luma.com/embed/calendar/${ID}/events" width="600" height="450"></iframe>`,
    ],
  ])("takes %s", (_what, pasted) => {
    expect(parseLumaCalendarInput(pasted)).toBe(ID);
  });

  it.each([
    "",
    "https://luma.com/genai-sf",
    `https://luma.com.example.com/calendar/${ID}`,
    `https://example.com/calendar/${ID}`,
    `${ID}/../../evil`,
    "https://luma.com/embed/event/evt-abc/simple",
  ])("refuses %j", (pasted) => {
    expect(parseLumaCalendarInput(pasted)).toBeNull();
  });
});

describe("findLumaCalendarId", () => {
  afterEach(() => vi.unstubAllGlobals());

  function stubPage(body: string, status = 200) {
    const fetched = vi.fn(async (_url: string) => new Response(body, { status }));
    vi.stubGlobal("fetch", fetched);
    return fetched;
  }
  const appTag = (argument: string) =>
    `<meta name="apple-itunes-app" content="app-id=1546150895, app-argument=luma://${argument}"/>`;

  it.each([
    "https://luma.com/genai-sf",
    " luma.com/genai-sf/ ",
    "https://www.luma.com/genai-sf?k=c",
    "https://lu.ma/genai-sf",
  ])("asks Luma which calendar %j is", async (pasted) => {
    const fetched = stubPage(`{"api_id":"cal-another"}${appTag(`calendar/${ID}`)}`);
    expect(await findLumaCalendarId(pasted)).toBe(ID);
    expect(fetched.mock.calls).toEqual([["https://luma.com/genai-sf"]]);
  });

  it("takes an id without asking Luma", async () => {
    const fetched = stubPage("");
    expect(await findLumaCalendarId(ID)).toBe(ID);
    expect(fetched).not.toHaveBeenCalled();
  });

  it.each([
    "",
    "https://example.com/genai-sf",
    "https://luma.com.example.com/genai-sf",
    "https://luma.com@example.com/genai-sf",
    "https://example.com/?next=https://luma.com/genai-sf",
    "https://luma.com/",
    "https://luma.com/../genai-sf",
  ])("fetches nothing for %j", async (pasted) => {
    const fetched = stubPage(appTag(`calendar/${ID}`));
    expect(await findLumaCalendarId(pasted)).toBeNull();
    expect(fetched).not.toHaveBeenCalled();
  });

  it("refuses an event's page, though it names its calendar", async () => {
    stubPage(`{"calendar_api_id":"${ID}"}${appTag("event/evt-abc")}`);
    expect(await findLumaCalendarId("https://luma.com/7c46wop5")).toBeNull();
  });

  it("refuses a page Luma doesn't have, or can't serve", async () => {
    stubPage(appTag(`calendar/${ID}`), 404);
    expect(await findLumaCalendarId("https://luma.com/nope")).toBeNull();
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    expect(await findLumaCalendarId("https://luma.com/nope")).toBeNull();
  });
});

it("embeds a calendar from Luma's own host", () => {
  expect(lumaCalendarEmbedUrl(ID)).toBe(`https://luma.com/embed/calendar/${ID}/events?lt=light`);
});

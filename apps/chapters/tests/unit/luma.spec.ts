import { describe, expect, it } from "vitest";
import { lumaCalendarEmbedUrl, parseLumaCalendarInput } from "../../src/lib/events/luma";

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

it("embeds a calendar from Luma's own host", () => {
  expect(lumaCalendarEmbedUrl(ID)).toBe(`https://luma.com/embed/calendar/${ID}/events?lt=light`);
});

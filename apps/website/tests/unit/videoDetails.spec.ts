import { afterEach, describe, expect, it, vi } from "vitest";
import { parseIsoDuration, videoSeconds, videoThumbnail } from "../../src/lib/videoDetails";

const YOUTUBE = "https://www.youtube.com/watch?v=LzbJacGGt1o";
const VIMEO = "https://vimeo.com/123456";

/** Answers each address starting with one of `answers`' keys, and 404 for the rest; says what was asked. */
function services(answers: Record<string, unknown>) {
  const asked: { url: string; headers: Headers }[] = [];
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    asked.push({ url, headers: new Headers(init?.headers) });
    const found = Object.entries(answers).find(([start]) => url.startsWith(start));
    if (!found) return new Response("", { status: 404 });
    return typeof found[1] === "string" ? new Response(found[1]) : Response.json(found[1]);
  });
  return asked;
}

afterEach(() => vi.unstubAllGlobals());

describe("a video's length", () => {
  it("is read as YouTube writes it", () => {
    for (const [text, seconds] of [
      ["PT45S", 45],
      ["PT3M31S", 211],
      ["PT1H4M35S", 3875],
      ["P1DT1S", 86401],
      ["P0D", null],
      ["", null],
      ["3:31", null],
    ] as const) {
      expect(parseIsoDuration(text)).toBe(seconds);
    }
  });

  it("comes from YouTube with a key, which stays out of the address", async () => {
    const asked = services({
      "https://www.googleapis.com/youtube/v3/videos": {
        items: [{ contentDetails: { duration: "PT3M31S" } }],
      },
    });
    expect(await videoSeconds(YOUTUBE, "a-key")).toBe(211);
    expect(asked[0]!.url).not.toContain("a-key");
    expect(asked[0]!.headers.get("X-Goog-Api-Key")).toBe("a-key");
  });

  it("isn't asked of YouTube without a key", async () => {
    const asked = services({});
    expect(await videoSeconds(YOUTUBE, undefined)).toBeNull();
    expect(asked).toEqual([]);
  });

  it("comes from Vimeo without one", async () => {
    services({ "https://vimeo.com/api/oembed.json": { duration: 62 } });
    expect(await videoSeconds(VIMEO, undefined)).toBe(62);
  });

  it("is unknown when the service doesn't answer, or the link is to neither", async () => {
    vi.stubGlobal("fetch", async () => Promise.reject(new Error("down")));
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await videoSeconds(VIMEO, undefined)).toBeNull();
    expect(await videoSeconds("https://example.org/film", "a-key")).toBeNull();
  });
});

describe("a video's thumbnail", () => {
  it("is YouTube's largest, or the one every video has", async () => {
    services({ "https://i.ytimg.com/vi/LzbJacGGt1o/": "large" });
    expect(await (await videoThumbnail(YOUTUBE))!.text()).toBe("large");
    services({ "https://i.ytimg.com/vi/LzbJacGGt1o/hqdefault.jpg": "small" });
    expect(await (await videoThumbnail(YOUTUBE))!.text()).toBe("small");
  });

  it("is Vimeo's, only from where Vimeo keeps them", async () => {
    services({
      "https://vimeo.com/api/oembed.json": { thumbnail_url: "https://i.vimeocdn.com/video/1" },
      "https://i.vimeocdn.com/": "picture",
    });
    expect(await (await videoThumbnail(VIMEO))!.text()).toBe("picture");
    const asked = services({
      "https://vimeo.com/api/oembed.json": { thumbnail_url: "https://example.org/x" },
    });
    expect(await videoThumbnail(VIMEO)).toBeNull();
    expect(asked).toHaveLength(1);
  });

  it("is none when the picture stops arriving", async () => {
    const stalled = () =>
      new ReadableStream({ start: (controller) => controller.error(new Error("timed out")) });
    const fetch = vi.fn(async () => new Response(stalled()));
    vi.stubGlobal("fetch", fetch);
    expect(await videoThumbnail(YOUTUBE)).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("is none for a link to neither", async () => {
    expect(await videoThumbnail("https://example.org/film")).toBeNull();
  });
});

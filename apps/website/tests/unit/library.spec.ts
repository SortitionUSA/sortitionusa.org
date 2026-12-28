import { describe, expect, it } from "vitest";
import {
  byKind,
  DURATION_PATTERN,
  embedFor,
  formatDuration,
  hostOf,
  itemFromRow,
  libraryImageKey,
  newLibraryImageKey,
  isLibraryImageKey,
  parseDuration,
  videoOf,
} from "../../src/lib/library";

describe("a library item's player", () => {
  it("plays a YouTube video, from any of its link's shapes, in the no-cookie player", () => {
    const player = "https://www.youtube-nocookie.com/embed/LzbJacGGt1o";
    for (const link of [
      "https://www.youtube.com/watch?v=LzbJacGGt1o",
      "https://m.youtube.com/watch?v=LzbJacGGt1o&t=30",
      "https://youtu.be/LzbJacGGt1o?si=abc",
      "https://www.youtube.com/shorts/LzbJacGGt1o",
      "https://www.youtube.com/embed/LzbJacGGt1o",
    ]) {
      expect(embedFor(link)).toMatchObject({ shape: "video", src: player });
    }
  });

  it("plays a Vimeo video", () => {
    expect(embedFor("https://vimeo.com/123456")).toMatchObject({
      shape: "video",
      src: "https://player.vimeo.com/video/123456",
    });
  });

  it("plays an Apple Podcasts or Spotify episode, but not a whole show", () => {
    expect(
      embedFor("https://podcasts.apple.com/us/podcast/freakonomics-radio/id354668519?i=1000800114860"),
    ).toMatchObject({
      shape: "audio",
      src: "https://embed.podcasts.apple.com/us/podcast/freakonomics-radio/id354668519?i=1000800114860",
    });
    expect(embedFor("https://podcasts.apple.com/us/podcast/freakonomics-radio/id354668519")).toBeNull();
    expect(embedFor("https://open.spotify.com/episode/4rOoJ6Egrf8K2IrywzwOMk")).toMatchObject({
      shape: "audio",
      src: "https://open.spotify.com/embed/episode/4rOoJ6Egrf8K2IrywzwOMk",
    });
  });

  it("has none for anything else, and never puts what was typed into a player's address", () => {
    expect(
      embedFor("https://www.pushkin.fm/podcasts/revisionist-history/the-powerball-revolution"),
    ).toBeNull();
    expect(embedFor("http://www.youtube.com/watch?v=LzbJacGGt1o")).toBeNull();
    expect(embedFor('https://www.youtube.com/watch?v="><script>')).toBeNull();
    expect(embedFor("https://evil.example/youtube.com/watch?v=LzbJacGGt1o")).toBeNull();
    expect(embedFor("https://youtube.com.evil.example/watch?v=LzbJacGGt1o")).toBeNull();
    expect(embedFor("not a link")).toBeNull();
  });
});

describe("the video a link goes to", () => {
  it("is named by its service and id, and is null for any other link", () => {
    expect(videoOf("https://youtu.be/LzbJacGGt1o")).toEqual({ service: "youtube", id: "LzbJacGGt1o" });
    expect(videoOf("https://vimeo.com/123456")).toEqual({ service: "vimeo", id: "123456" });
    for (const link of ["https://youtu.be/short", "https://vimeo.com/about", "https://example.org", "x"]) {
      expect(videoOf(link)).toBeNull();
    }
  });
});

describe("an item's link", () => {
  it("is named by its host", () => {
    expect(hostOf("https://www.youtube.com/watch?v=x")).toBe("youtube.com");
    expect(hostOf("nonsense")).toBe("");
  });
});

describe("an item's length", () => {
  it("is read and shown in minutes and seconds, with hours when it has them", () => {
    for (const [text, seconds] of [
      ["0:45", 45],
      ["3:16", 196],
      ["27:54", 1674],
      ["1:04:35", 3875],
    ] as const) {
      expect(parseDuration(text)).toBe(seconds);
      expect(formatDuration(seconds)).toBe(text);
    }
    expect(parseDuration("64:35")).toBe(3875);
  });

  it("is nothing else", () => {
    for (const text of ["", "27", "0:00", "3:75", "1:75:00", "1:100:00", "an hour", "-1:00"]) {
      expect(parseDuration(text)).toBeNull();
    }
  });

  it("is held to the same shape by the form", () => {
    const field = new RegExp(`^(?:${DURATION_PATTERN.source.slice(1, -1)})$`, "v");
    expect(field.test("1:04:35")).toBe(true);
    expect(field.test("27 minutes")).toBe(false);
  });
});

describe("a library image", () => {
  it("is given a fresh key under library/, which its routes accept", () => {
    const key = newLibraryImageKey("png");
    expect(key).toMatch(/^library\/[0-9a-f-]+\.png$/);
    expect(isLibraryImageKey(key)).toBe(true);
    expect(libraryImageKey(key.slice("library/".length))).toBe(key);
  });

  it("is never another folder's", () => {
    for (const name of ["../people/ada.jpg", "x/../../users/a.png", "users/a.png", "", undefined]) {
      expect(libraryImageKey(name)).toBeNull();
    }
    expect(isLibraryImageKey("people/ada.jpg")).toBe(false);
  });
});

describe("the library's items", () => {
  const row = {
    id: "a",
    kind: "book" as const,
    title: "A",
    url: "https://example.org",
    description: "One.\n\nTwo.",
    image_key: "library/a.webp",
    duration_seconds: null,
  };

  it("show an image where the site serves it, and a description in paragraphs", () => {
    const item = itemFromRow(row);
    expect(item.image).toBe("/library/images/a.webp");
    expect(item.description).toEqual(["One.", "Two."]);
    expect(item.embed).toBeNull();
    expect(item.duration).toBeNull();
  });

  it("have no image when they are articles", () => {
    expect(itemFromRow({ ...row, kind: "article", image_key: null }).image).toBeNull();
  });

  it("are grouped by kind, every kind listed even with none", () => {
    const grouped = byKind([row]);
    expect(Object.keys(grouped)).toEqual(["video", "podcast", "article", "book"]);
    expect(grouped.book).toHaveLength(1);
    expect(grouped.article).toEqual([]);
  });
});

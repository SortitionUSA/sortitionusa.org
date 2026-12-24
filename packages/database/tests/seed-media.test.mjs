import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { describe, it } from "node:test";
import { contentType, folderFiles, mediaFiles, seed } from "../scripts/seed-media.mjs";

const missing = Object.assign(new Error("Command failed"), {
  stdout: "",
  stderr: "✘ [ERROR] The specified key does not exist.",
});

function fakeWrangler(present) {
  const calls = [];
  const wrangler = async (args) => {
    calls.push(args);
    if (args[2] === "get" && !present.has(args[3])) throw missing;
    return { stdout: "", stderr: "" };
  };
  return { calls, wrangler };
}

describe("seeding a bucket", () => {
  const files = [
    { path: "/m/people/ada.jpg", key: "people/ada.jpg" },
    { path: "/m/people/bo.png", key: "people/bo.png" },
  ];

  it("adds only the keys the bucket doesn't hold, and never puts over one it does", async () => {
    const { calls, wrangler } = fakeWrangler(new Set(["b/people/ada.jpg"]));
    assert.deepEqual(await seed("b", files, wrangler), {
      added: ["people/bo.png"],
      kept: ["people/ada.jpg"],
    });
    const puts = calls.filter((args) => args[2] === "put");
    assert.deepEqual(puts, [
      ["r2", "object", "put", "b/people/bo.png", "--file", "/m/people/bo.png", "--content-type", "image/png"],
    ]);
  });

  it("stops at a failure that isn't a missing key, rather than uploading over it", async () => {
    const denied = Object.assign(new Error("Command failed"), {
      stderr: "Authentication error [code: 10000]",
    });
    const wrangler = async () => {
      throw denied;
    };
    await assert.rejects(seed("b", files, wrangler), denied);
  });

  it("refuses a file the website wouldn't serve inline", () => {
    assert.equal(contentType("x/ada.JPG"), "image/jpeg");
    assert.throws(() => contentType("x/page.html"), /not a PNG, JPEG, WebP or GIF/);
  });
});

describe("media/", () => {
  it("holds every photo the people migration names, at people/<photo>", () => {
    const sql = readFileSync(new URL("../migrations/0013_people.sql", import.meta.url), "utf8");
    const named = [...sql.matchAll(/'([a-z0-9-]+\.(?:jpg|png))'/g)].map(([, photo]) => `people/${photo}`);
    const keys = mediaFiles().map(({ key }) => key);
    assert.ok(named.length > 0);
    for (const key of named) assert.ok(keys.includes(key), `${key} is missing from media/`);
  });

  it("holds every library image a migration names, at its key", () => {
    const named = readdirSync(new URL("../migrations/", import.meta.url)).flatMap((file) =>
      [
        ...readFileSync(new URL(`../migrations/${file}`, import.meta.url), "utf8").matchAll(
          /'(library\/[a-z0-9-]+\.[a-z]+)'/g,
        ),
      ].map(([, key]) => key),
    );
    const keys = mediaFiles().map(({ key }) => key);
    assert.ok(named.length > 0);
    for (const key of named) assert.ok(keys.includes(key), `${key} is missing from media/`);
  });

  it("is seeded a folder at a time, each to its own bucket", () => {
    const seeded = ["people", "library"].flatMap((folder) => folderFiles(folder));
    assert.deepEqual(new Set(seeded.map(({ key }) => key)), new Set(mediaFiles().map(({ key }) => key)));
    assert.throws(() => folderFiles("nobody"), /no folder nobody/);
  });

  it("holds only files the seed can upload", () => {
    for (const { path } of mediaFiles()) contentType(path);
  });
});

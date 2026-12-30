import { describe, expect, it } from "vitest";
import { serveMedia } from "../../src/lib/media";
import { accountPhotoUrl, servePhoto, type Env } from "../../src/lib/peopleMedia";

function bucket(objects: Record<string, { body: string; contentType?: string }>): R2Bucket {
  return {
    get: async (key: string) => {
      const object = objects[key];
      if (!object) return null;
      return {
        body: object.body,
        httpEtag: `"${key}"`,
        httpMetadata: object.contentType ? { contentType: object.contentType } : {},
      };
    },
  } as unknown as R2Bucket;
}

const env = (objects: Parameters<typeof bucket>[0] = {}): Env => ({
  PEOPLE_MEDIA: bucket(objects),
});

const get = (path: string, method = "GET") => new Request(`https://sortitionusa.dev${path}`, { method });

describe("a photo", () => {
  it("is served from the bucket at people/<photo>", async () => {
    const response = await servePhoto(
      get("/people/ada.jpg"),
      env({ "people/ada.jpg": { body: "jpeg", contentType: "image/jpeg" } }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/jpeg");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await response.text()).toBe("jpeg");
  });

  it("is downloaded rather than rendered when stored as anything but an image", async () => {
    const response = await servePhoto(
      get("/people/ada.jpg"),
      env({ "people/ada.jpg": { body: "<script>", contentType: "text/html" } }),
    );
    expect(response.headers.get("content-type")).toBe("application/octet-stream");
    expect(response.headers.get("content-disposition")).toBe("attachment");
  });

  it("is a 404 when the bucket doesn't hold it", async () => {
    expect((await servePhoto(get("/people/nobody.jpg"), env())).status).toBe(404);
  });

  it("is never looked up for a path no photo column could name", async () => {
    const reads: string[] = [];
    const watched = env();
    watched.PEOPLE_MEDIA = {
      get: async (key: string) => (reads.push(key), null),
    } as unknown as R2Bucket;
    for (const path of ["/people/", "/people/a/b.jpg", "/people/..%2Fsecret.jpg", "/people/Ada.jpg"]) {
      expect((await servePhoto(get(path), watched)).status, path).toBe(404);
    }
    expect(reads).toEqual([]);
  });

  it("is served at /photos/users/<name> when someone uploaded it on chapters", async () => {
    const response = await servePhoto(
      get("/photos/users/0a1b-2c.webp"),
      env({ "users/0a1b-2c.webp": { body: "webp", contentType: "image/webp" } }),
    );
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("webp");
  });

  it("reads nothing else under /photos", async () => {
    const reads: string[] = [];
    const watched = env();
    watched.PEOPLE_MEDIA = {
      get: async (key: string) => (reads.push(key), null),
    } as unknown as R2Bucket;
    for (const path of [
      "/photos/people/ada.jpg",
      "/photos/users/a/b.jpg",
      "/photos/users/a..b.jpg",
      "/photos/x.jpg",
    ]) {
      expect((await servePhoto(get(path), watched)).status, path).toBe(404);
    }
    expect(reads).toEqual([]);
  });

  it("answers only reads", async () => {
    expect((await servePhoto(get("/people/ada.jpg", "POST"), env())).status).toBe(405);
    // Whether or not there is such an image: the method is what's wrong.
    expect((await serveMedia(get("/library/images/none.webp", "POST"), bucket({}), null)).status).toBe(405);
    expect((await serveMedia(get("/library/images/none.webp"), bucket({}), null)).status).toBe(404);
  });
});

describe("an account's photo", () => {
  it.each([
    ["people/ada.jpg", "/people/ada.jpg"],
    ["users/0a1b.png", "/photos/users/0a1b.png"],
    [null, null],
    ["users/../x.png", null],
    ["chapters/dc/x.png", null],
  ])("at %j is shown from %j", (key, url) => {
    expect(accountPhotoUrl(key)).toBe(url);
  });
});

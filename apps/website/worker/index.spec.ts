import { describe, expect, it } from "vitest";
import worker, { servePhoto, type Env } from "./index";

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
  ASSETS: { fetch: async () => new Response("asset") } as unknown as Fetcher,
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

  it("answers only reads", async () => {
    expect((await servePhoto(get("/people/ada.jpg", "POST"), env())).status).toBe(405);
  });
});

describe("anything else", () => {
  it("is the static site's", async () => {
    const response = await worker.fetch(get("/leadership"), env());
    expect(await response.text()).toBe("asset");
  });
});

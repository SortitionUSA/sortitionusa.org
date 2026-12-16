import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { fakeContext } from "../helpers/fakeContext";
import { seedChapter, seedUser } from "../helpers/seed";
import { getUserById, setUserPhotoKey } from "@sortitionusa/accounts/db/users";
import { GET as photoRoute } from "../../src/pages/photos/[...key]";
import { discardUserPhoto, storeUserPhoto } from "@sortitionusa/accounts/accounts/storePhoto";

const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);

async function fetchPhoto(key: string, host = "accounts.sortitionusa.org") {
  const chapter = host.startsWith("accounts.")
    ? null
    : await seedChapter(env.DB, { slug: host.split(".")[0]!, displayName: "Photos" });
  return photoRoute(
    fakeContext({
      request: new Request(`https://${host}/photos/${key}`),
      tenant: chapter ? { kind: "chapter", chapter } : { kind: "global" },
      params: { key },
    }) as never,
  );
}

describe("the account photo route", () => {
  it("serves an uploaded photo on the accounts host and on a chapter's", async () => {
    const key = `users/${crypto.randomUUID()}.png`;
    await env.PEOPLE_MEDIA.put(key, PNG_BYTES, { httpMetadata: { contentType: "image/png" } });

    for (const host of ["accounts.sortitionusa.org", "photos-dc.sortitionusa.org"]) {
      const res = await fetchPhoto(key, host);
      expect(res.status, host).toBe(200);
      expect(res.headers.get("content-type")).toBe("image/png");
      expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    }
  });

  it("serves a leadership photo an account points at", async () => {
    await env.PEOPLE_MEDIA.put("people/someone.jpg", PNG_BYTES, {
      httpMetadata: { contentType: "image/jpeg" },
    });
    expect((await fetchPhoto("people/someone.jpg")).status).toBe(200);
  });

  it("reads nothing outside the two shapes an account's photo has", async () => {
    await env.PEOPLE_MEDIA.put("other/x.png", PNG_BYTES, { httpMetadata: { contentType: "image/png" } });
    for (const key of ["other/x.png", "users/../other/x.png", "users/a/b.png", "users/X.png"]) {
      expect((await fetchPhoto(key)).status, key).toBe(404);
    }
  });

  it("downloads, never renders, an object of any other type", async () => {
    const key = `users/${crypto.randomUUID()}.png`;
    await env.PEOPLE_MEDIA.put(key, "<script>", { httpMetadata: { contentType: "text/html" } });
    const res = await fetchPhoto(key);
    expect(res.headers.get("content-type")).toBe("application/octet-stream");
    expect(res.headers.get("content-disposition")).toBe("attachment");
  });
});

describe("storing and discarding an account's photo", () => {
  const upload = () => new File([PNG_BYTES], "me.html", { type: "text/html" });

  it("stores the bytes' own type under a fresh users/ key", async () => {
    const result = await storeUserPhoto(env.PEOPLE_MEDIA, upload());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.key).toMatch(/^users\/[0-9a-f-]+\.png$/);
    expect((await env.PEOPLE_MEDIA.head(result.key))?.httpMetadata?.contentType).toBe("image/png");
  });

  it("refuses bytes that aren't an image", async () => {
    const result = await storeUserPhoto(env.PEOPLE_MEDIA, new File(["<svg/>"], "a.png"));
    expect(result.ok).toBe(false);
  });

  // A photo is fetched on every page naming its owner; /account shrinks one
  // well under this, so it only turns away an unshrunk one.
  it("refuses a photo over 512 KB, which a chapter's photo may be", async () => {
    const heavy = new Uint8Array(512 * 1024 + 1);
    heavy.set(PNG_BYTES);
    const result = await storeUserPhoto(env.PEOPLE_MEDIA, new File([heavy], "big.png"));
    expect(result).toEqual({ ok: false, error: "Image must be 512 KB or smaller." });
  });

  it("discards an upload", async () => {
    const stored = await storeUserPhoto(env.PEOPLE_MEDIA, upload());
    if (!stored.ok) throw new Error(stored.error);
    await discardUserPhoto(env.PEOPLE_MEDIA, stored.key);
    expect(await env.PEOPLE_MEDIA.head(stored.key)).toBeNull();
  });

  // The website serves people/ too: an account moving off a leadership photo
  // must leave the page's photo where it is.
  it("never discards a leadership photo", async () => {
    await env.PEOPLE_MEDIA.put("people/kept.jpg", PNG_BYTES);
    await discardUserPhoto(env.PEOPLE_MEDIA, "people/kept.jpg");
    expect(await env.PEOPLE_MEDIA.head("people/kept.jpg")).not.toBeNull();
  });
});

describe("setUserPhotoKey", () => {
  it("answers the key it replaced, for the caller to discard", async () => {
    const user = await seedUser(env.DB, "photo-owner@example.com");
    expect(await setUserPhotoKey(env.DB, user.id, "users/a.png")).toBeNull();
    expect(await setUserPhotoKey(env.DB, user.id, "users/b.png")).toBe("users/a.png");
    expect(await setUserPhotoKey(env.DB, user.id, null)).toBe("users/b.png");
    expect((await getUserById(env.DB, user.id))?.photo_key).toBeNull();
  });
});

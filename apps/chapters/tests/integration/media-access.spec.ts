import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { seedChapter, seedRole, seedUser } from "../helpers/seed";
import { fakeContext, type FakeContextOptions } from "../helpers/fakeContext";
import { GET as mediaRoute } from "../../src/pages/media/[...key]";
import { getUserRoles } from "@sortitionusa/accounts/db/roles";
import type { ChapterRow } from "@sortitionusa/accounts/db/types";

const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);

async function putObject(key: string, contentType: string, bytes = PNG_BYTES): Promise<void> {
  await env.CHAPTER_MEDIA.put(key, bytes, { httpMetadata: { contentType } });
}

function request(chapter: ChapterRow, key: string, opts: Partial<FakeContextOptions> = {}) {
  return mediaRoute(
    fakeContext({
      request: new Request(`https://${chapter.slug}.sortitionusa.org/media/${key}`),
      tenant: { kind: "chapter", chapter },
      params: { key },
      ...opts,
    }) as never,
  );
}

describe("media route scopes objects to the requesting tenant", () => {
  it("serves a chapter's own object", async () => {
    const chapter = await seedChapter(env.DB, { slug: "dc", displayName: "DC" });
    const key = `chapters/dc/content/photos/${crypto.randomUUID()}.png`;
    await putObject(key, "image/png");

    const res = await request(chapter, key);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
  });

  // Regression: the route used to derive the chapter from the KEY rather than
  // the request's tenant, so every host served every object in the bucket —
  // turning one malicious upload into stored XSS against every other chapter
  // and the global admin origin.
  it("refuses to serve another chapter's object", async () => {
    const dc = await seedChapter(env.DB, { slug: "dc2", displayName: "DC2" });
    await seedChapter(env.DB, { slug: "nyc2", displayName: "NYC2" });
    const foreignKey = `chapters/nyc2/content/photos/${crypto.randomUUID()}.png`;
    await putObject(foreignKey, "image/png");

    const res = await request(dc, foreignKey);
    expect(res.status).toBe(404);
  });

  it("refuses to serve any object on the global admin tenant", async () => {
    const chapter = await seedChapter(env.DB, { slug: "dc3", displayName: "DC3" });
    const key = `chapters/dc3/content/photos/${crypto.randomUUID()}.png`;
    await putObject(key, "image/png");

    const res = await mediaRoute(
      fakeContext({
        request: new Request(`https://accounts.sortitionusa.org/media/${key}`),
        tenant: { kind: "global" },
        params: { key },
      }) as never,
    );
    expect(res.status).toBe(404);
    void chapter;
  });

  it("rejects a key that only looks like it belongs to this chapter", async () => {
    const chapter = await seedChapter(env.DB, { slug: "dc4", displayName: "DC4" });
    const key = "chapters/dc4-evil/content/photos/x.png";
    await putObject(key, "image/png");

    const res = await request(chapter, key);
    expect(res.status).toBe(404);
  });

  // The chapter prefix alone isn't enough: the placement segment is what
  // decides whether the visibility check applies, so an object that sits
  // outside both placements has no access rules and must not be served.
  it("rejects a key under the chapter prefix but outside a known placement", async () => {
    const chapter = await seedChapter(env.DB, { slug: "dc7", displayName: "DC7" });
    const key = "chapters/dc7/photos/unplaced.png";
    await putObject(key, "image/png");

    const res = await request(chapter, key);
    expect(res.status).toBe(404);
  });
});

describe("media route splits public identity assets from chapter content", () => {
  // A members-only chapter still has to render its own login page to someone
  // who has no session yet. If the logo on that page 404s, the chapter is
  // unrenderable to exactly the person it is asking to sign in.
  it("serves a public asset to an anonymous visitor on a members-only chapter", async () => {
    const chapter = await seedChapter(
      env.DB,
      { slug: "private2", displayName: "Private2" },
      { visibility: "members_only" },
    );
    const key = `chapters/private2/public/brand/${crypto.randomUUID()}.png`;
    await putObject(key, "image/png");

    const res = await request(chapter, key);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    // Nothing about a public asset is per-visitor, so a shared cache may hold
    // it even though the chapter itself is members-only.
    expect(res.headers.get("cache-control")).toBe("public, max-age=3600");
  });

  it("still hides that chapter's content assets from the same visitor", async () => {
    const chapter = await seedChapter(
      env.DB,
      { slug: "private3", displayName: "Private3" },
      { visibility: "members_only" },
    );
    const publicKey = `chapters/private3/public/brand/${crypto.randomUUID()}.png`;
    const contentKey = `chapters/private3/content/photos/${crypto.randomUUID()}.png`;
    await putObject(publicKey, "image/png");
    await putObject(contentKey, "image/png");

    expect((await request(chapter, publicKey)).status).toBe(200);
    expect((await request(chapter, contentKey)).status).toBe(404);
  });

  // The split is about placement, not about the chapter: on a public chapter
  // both are served, and neither is per-visitor.
  it("serves both placements on a public chapter", async () => {
    const chapter = await seedChapter(env.DB, { slug: "open1", displayName: "Open" });
    const publicKey = `chapters/open1/public/brand/${crypto.randomUUID()}.png`;
    const contentKey = `chapters/open1/content/photos/${crypto.randomUUID()}.png`;
    await putObject(publicKey, "image/png");
    await putObject(contentKey, "image/png");

    for (const key of [publicKey, contentKey]) {
      const res = await request(chapter, key);
      expect(res.status).toBe(200);
      expect(res.headers.get("cache-control")).toBe("public, max-age=3600");
    }
  });

  // The public placement is a read-side carve-out, not a hole in tenancy.
  it("refuses another chapter's public asset", async () => {
    const dc = await seedChapter(env.DB, { slug: "dc8", displayName: "DC8" });
    await seedChapter(env.DB, { slug: "nyc8", displayName: "NYC8" });
    const foreignKey = `chapters/nyc8/public/brand/${crypto.randomUUID()}.png`;
    await putObject(foreignKey, "image/png");

    const res = await request(dc, foreignKey);
    expect(res.status).toBe(404);
  });

  // Placement decides who may read the bytes, never how they are served: an
  // always-public asset is still only ever handed back as a validated image
  // type, or as a download.
  it("hardens a public asset the same way as a content asset", async () => {
    const chapter = await seedChapter(env.DB, { slug: "open2", displayName: "Open2" });
    const key = "chapters/open2/public/brand/smuggled.html";
    await putObject(key, "text/html", new TextEncoder().encode("<script>alert(1)</script>"));

    const res = await request(chapter, key);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/octet-stream");
    expect(res.headers.get("content-disposition")).toBe("attachment");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
  });
});

describe("media route keeps a chapter's gallery for its members", () => {
  it("serves it on a public chapter to someone with a role there, and to no one else", async () => {
    const chapter = await seedChapter(env.DB, { slug: "gallery1", displayName: "Gallery" });
    const other = await seedChapter(env.DB, { slug: "gallery2", displayName: "Other" });
    const key = `chapters/gallery1/members/gallery/${crypto.randomUUID()}.png`;
    await putObject(key, "image/png");
    const member = await seedUser(env.DB, "gallery-member@example.com");
    const stranger = await seedUser(env.DB, "gallery-stranger@example.com");
    await seedRole(env.DB, member.id, chapter.id, "member");
    await seedRole(env.DB, stranger.id, other.id, "admin");

    expect((await request(chapter, key)).status).toBe(404);
    expect(
      (await request(chapter, key, { user: stranger, roles: await getUserRoles(env.DB, stranger.id) }))
        .status,
    ).toBe(404);

    const served = await request(chapter, key, {
      user: member,
      roles: await getUserRoles(env.DB, member.id),
    });
    expect(served.status).toBe(200);
    expect(served.headers.get("cache-control")).toBe("private, no-store");
  });
});

describe("media route hardens the response", () => {
  it("sets nosniff and inline disposition for a real image", async () => {
    const chapter = await seedChapter(env.DB, { slug: "dc5", displayName: "DC5" });
    const key = `chapters/dc5/content/photos/${crypto.randomUUID()}.png`;
    await putObject(key, "image/png");

    const res = await request(chapter, key);
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("content-disposition")).toBe("inline");
  });

  // Defence in depth for an object stored by an older build, before uploads
  // were validated: never echo a non-image content type back to the browser.
  it("downgrades an unexpected stored content type to an attachment", async () => {
    const chapter = await seedChapter(env.DB, { slug: "dc6", displayName: "DC6" });
    const key = `chapters/dc6/content/photos/legacy.html`;
    await putObject(key, "text/html", new TextEncoder().encode("<script>alert(1)</script>"));

    const res = await request(chapter, key);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/octet-stream");
    expect(res.headers.get("content-disposition")).toBe("attachment");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it("keeps members-only media out of shared caches and away from anonymous visitors", async () => {
    const chapter = await seedChapter(
      env.DB,
      { slug: "private1", displayName: "Private" },
      { visibility: "members_only" },
    );
    const key = `chapters/private1/content/photos/${crypto.randomUUID()}.png`;
    await putObject(key, "image/png");

    const anon = await request(chapter, key);
    expect(anon.status).toBe(404);

    const member = await seedUser(env.DB, "media-member@example.com");
    await seedRole(env.DB, member.id, chapter.id, "member");
    const asMember = await request(chapter, key, {
      user: member,
      roles: [
        {
          id: "r",
          user_id: member.id,
          chapter_id: chapter.id,
          role: "member",
          granted_by: null,
          created_at: "now",
        },
      ],
    });
    expect(asMember.status).toBe(200);
    expect(asMember.headers.get("cache-control")).toBe("private, no-store");
  });
});

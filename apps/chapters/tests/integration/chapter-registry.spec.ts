import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { joinableChapter } from "@sortitionusa/accounts/accounts/join";
import { seedChapter } from "../helpers/seed";
import {
  getChapterById,
  getChapterBySlug,
  publishChapter,
  setChapterDisplayName,
  setChapterStatus,
} from "@sortitionusa/accounts/db/chapters";
import type { ChapterRow } from "@sortitionusa/accounts/db/types";

async function reload(chapterId: string): Promise<ChapterRow> {
  const row = await env.DB.prepare("SELECT * FROM chapters WHERE id = ?").bind(chapterId).first<ChapterRow>();
  return row!;
}

describe("renaming a chapter", () => {
  it("changes the name and nothing else about the row", async () => {
    const chapter = await seedChapter(
      env.DB,
      { slug: "rename-settings", displayName: "Old Name" },
      { description: "Original", themeAccentKey: "teal" },
    );

    await setChapterDisplayName(env.DB, chapter.id, "New Name");

    expect(await reload(chapter.id)).toMatchObject({
      display_name: "New Name",
      description: "Original",
      theme_accent_key: "teal",
      status: "active",
    });
  });

  it("does not move the chapter's address", async () => {
    // The whole reason rename and slug are separate writes. Tenancy comes from
    // the Host header, resolved by slug, so a rename that touched the slug
    // would silently relocate a live site and 404 every existing link to it.
    const chapter = await seedChapter(env.DB, { slug: "rename-address", displayName: "Before" });

    await setChapterDisplayName(env.DB, chapter.id, "After");

    const bySlug = await getChapterBySlug(env.DB, "rename-address");
    expect(bySlug?.id).toBe(chapter.id);
    expect(bySlug?.display_name).toBe("After");
  });

  it("renames a removed chapter, leaving it removed", async () => {
    // Removed chapters are listed on the global admin's page and can be
    // reactivated, so a name they can't fix while closed would come back wrong.
    const chapter = await seedChapter(env.DB, { slug: "rename-removed", displayName: "Closed" });
    await setChapterStatus(env.DB, chapter.id, "removed");

    await setChapterDisplayName(env.DB, chapter.id, "Closed, Renamed");

    const row = await reload(chapter.id);
    expect(row.display_name).toBe("Closed, Renamed");
    expect(row.status).toBe("removed");
    // Still not servable — renaming is not a back door to reactivation.
    expect(await getChapterBySlug(env.DB, "rename-removed")).toBeNull();
  });

  it("leaves every other chapter alone", async () => {
    const one = await seedChapter(env.DB, { slug: "rename-one", displayName: "One" });
    const two = await seedChapter(env.DB, { slug: "rename-two", displayName: "Two" });

    await setChapterDisplayName(env.DB, one.id, "One, Renamed");

    expect((await getChapterById(env.DB, two.id))?.display_name).toBe("Two");
  });
});

describe("publishing a chapter", () => {
  it("opens an unpublished chapter to sign-up, and leaves every other alone", async () => {
    const chapter = await seedChapter(env.DB, { slug: "pub-one", displayName: "One", published: false });
    const other = await seedChapter(env.DB, { slug: "pub-two", displayName: "Two", published: false });
    // Its site resolves already, for its chair to sign in to.
    expect((await getChapterBySlug(env.DB, "pub-one"))?.published).toBe(0);
    expect(await joinableChapter(env.DB, "pub-one")).toBeNull();

    await publishChapter(env.DB, chapter.id);

    expect((await reload(chapter.id)).published).toBe(1);
    expect((await joinableChapter(env.DB, "pub-one"))?.id).toBe(chapter.id);
    expect((await reload(other.id)).published).toBe(0);
  });

  it("doesn't reopen a removed chapter", async () => {
    const chapter = await seedChapter(env.DB, { slug: "pub-shut", displayName: "Shut", published: false });
    await setChapterStatus(env.DB, chapter.id, "removed");
    await publishChapter(env.DB, chapter.id);
    expect(await getChapterBySlug(env.DB, "pub-shut")).toBeNull();
  });
});

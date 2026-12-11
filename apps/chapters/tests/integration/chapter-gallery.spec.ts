import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { seedChapter, seedUser } from "../helpers/seed";
import {
  addChapterPhoto,
  listChapterPhotos,
  MAX_CHAPTER_PHOTOS,
  removeChapterPhoto,
} from "@sortitionusa/accounts/db/chapterPhotos";

async function gallery(slug: string) {
  const chapter = await seedChapter(env.DB, { slug, displayName: slug });
  const ann = await seedUser(env.DB, `${slug}-ann@example.com`);
  const ben = await seedUser(env.DB, `${slug}-ben@example.com`);
  const add = (uploadedBy: string, name: string) =>
    addChapterPhoto(env.DB, {
      chapterId: chapter.id,
      key: `chapters/${slug}/members/gallery/${name}`,
      uploadedBy,
    });
  const photos = () => listChapterPhotos(env.DB, chapter.id);
  return { chapter, ann, ben, add, photos };
}

describe("a chapter's gallery", () => {
  it("lists its own photos, and no other chapter's", async () => {
    const here = await gallery("gallery-own");
    const there = await gallery("gallery-other");
    await here.add(here.ann.id, "a.png");
    await there.add(there.ann.id, "b.png");

    expect((await here.photos()).map((photo) => photo.key)).toEqual([
      "chapters/gallery-own/members/gallery/a.png",
    ]);
  });

  it("lets a member take out only their own, and an editor anyone's", async () => {
    const { chapter, ann, ben, add, photos } = await gallery("gallery-remove");
    await add(ann.id, "a.png");
    const { id, key } = (await photos())[0]!;
    const remove = (uploadedBy: string | null, chapterId = chapter.id) =>
      removeChapterPhoto(env.DB, { id, chapterId, uploadedBy });

    expect(await remove(ben.id)).toBeNull();
    // An editor of another chapter, naming this one's photo.
    expect(await remove(null, "another-chapter")).toBeNull();
    expect(await photos()).toHaveLength(1);

    expect(await remove(null)).toBe(key);
    expect(await photos()).toEqual([]);
  });

  it("takes no more once it is full", async () => {
    const { ann, add, photos } = await gallery("gallery-full");
    for (let i = 0; i < MAX_CHAPTER_PHOTOS; i++) expect(await add(ann.id, `${i}.png`)).toBe(true);

    expect(await add(ann.id, "one-more.png")).toBe(false);
    expect(await photos()).toHaveLength(MAX_CHAPTER_PHOTOS);
  });
});

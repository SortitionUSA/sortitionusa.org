import { ActionError } from "astro:actions";
import { z } from "astro:schema";
import { bucket, db, defineChapterAction, requireUser } from "./_shared";
import { can } from "@sortitionusa/accounts/rbac/authorize";
import {
  addChapterPhoto,
  MAX_CHAPTER_PHOTOS,
  removeChapterPhoto,
} from "@sortitionusa/accounts/db/chapterPhotos";
import { storeGalleryPhoto } from "../lib/r2/upload";

export const upload = defineChapterAction("chapter.gallery.upload", {
  input: z.object({ photo: z.instanceof(File) }),
  handler: async (input, context, chapter) => {
    if (input.photo.size === 0) {
      throw new ActionError({ code: "BAD_REQUEST", message: "Choose an image to upload." });
    }
    const stored = await storeGalleryPhoto(bucket(context), chapter.slug, input.photo);
    if (!stored.ok) throw new ActionError({ code: "BAD_REQUEST", message: stored.error });
    const added = await addChapterPhoto(db(context), {
      chapterId: chapter.id,
      key: stored.key,
      uploadedBy: requireUser(context).id,
    });
    if (!added) {
      await bucket(context).delete(stored.key);
      throw new ActionError({
        code: "CONFLICT",
        message: `The gallery is full, at ${MAX_CHAPTER_PHOTOS} images. Remove one to add another.`,
      });
    }
    return { success: true as const };
  },
});

// Anyone who may add a photo may take their own back; removing someone else's
// takes chapter.gallery.manage.
export const remove = defineChapterAction("chapter.gallery.upload", {
  input: z.object({ photoId: z.string() }),
  handler: async (input, context, chapter) => {
    const manages = can(context.locals.roles, "chapter.gallery.manage", { chapterId: chapter.id });
    const key = await removeChapterPhoto(db(context), {
      id: input.photoId,
      chapterId: chapter.id,
      uploadedBy: manages ? null : requireUser(context).id,
    });
    if (!key) {
      throw new ActionError({ code: "NOT_FOUND", message: "That isn't an image you can remove." });
    }
    await bucket(context).delete(key);
    return { success: true as const };
  },
});

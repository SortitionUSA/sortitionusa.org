import { chapterImageKey } from "./keys";
import { storePhoto, type StoredPhoto } from "@sortitionusa/accounts/accounts/storePhoto";

/** How large a logo is sent: its longer side, in pixels. The home page's is the largest, at 10rem. */
export const LOGO_EDGE = 512;
export const MAX_LOGO_BYTES = 512 * 1024;

/** How large a favicon is sent. With a logo in the same form, the two stay under Astro's cap (below). */
export const FAVICON_EDGE = 192;
export const MAX_FAVICON_BYTES = 128 * 1024;

/** How large a gallery image is sent: its longer side, in pixels, enough to fill a page. */
export const GALLERY_EDGE = 1600;
/** Under Astro's 1 MB cap on an action's body, so the action reads it and says why. */
export const MAX_GALLERY_BYTES = 960 * 1024;

/** A chapter's logo, which anyone may see. The caller records it, then deletes the one it replaced. */
export function storeChapterLogo(bucket: R2Bucket, slug: string, file: File): Promise<StoredPhoto> {
  return storePhoto(
    bucket,
    file,
    (extension) => chapterImageKey(slug, "public", "logos", extension),
    MAX_LOGO_BYTES,
  );
}

/** A chapter's favicon, as public as its logo and kept the same way. */
export function storeChapterFavicon(bucket: R2Bucket, slug: string, file: File): Promise<StoredPhoto> {
  return storePhoto(
    bucket,
    file,
    (extension) => chapterImageKey(slug, "public", "favicons", extension),
    MAX_FAVICON_BYTES,
  );
}

/** An image for the members' gallery, which only they may see. */
export function storeGalleryPhoto(bucket: R2Bucket, slug: string, file: File): Promise<StoredPhoto> {
  return storePhoto(
    bucket,
    file,
    (extension) => chapterImageKey(slug, "members", "gallery", extension),
    MAX_GALLERY_BYTES,
  );
}

import { isAllowedImageType } from "@sortitionusa/accounts/accounts/imageType";

/**
 * The response for an uploaded image read back out of R2, for every route
 * that serves one (src/pages/media, src/pages/photos): only the types an
 * upload can be given are served inline, under the type stored for them, and
 * anything else is forced to download — with nosniff, so no browser
 * re-interprets the bytes as something executable. Routes decide who may
 * read an object and for how long it may be cached; never how it is served.
 */
export function storedImageResponse(object: R2ObjectBody, cacheControl: string): Response {
  const storedType = object.httpMetadata?.contentType ?? "";
  const isInline = isAllowedImageType(storedType);
  return new Response(object.body, {
    headers: {
      "Content-Type": isInline ? storedType : "application/octet-stream",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": isInline ? "inline" : "attachment",
      "Cache-Control": cacheControl,
      ETag: object.httpEtag,
    },
  });
}

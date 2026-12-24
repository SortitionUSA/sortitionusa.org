import { isAllowedImageType } from "@sortitionusa/accounts/accounts/imageType";

export interface Env {
  PEOPLE_MEDIA: R2Bucket;
}

/**
 * Answers a request for the image at `key` in the shared bucket: a person's photo (./peopleMedia.ts)
 * or a library item's. The caller has decided the request may have it, and passes null for one
 * there is no such image for. An image only some may see is `private`, so no shared cache keeps it
 * for anyone else.
 */
export async function serveMedia(
  request: Request,
  env: Env,
  key: string | null,
  cache: "public" | "private" = "public",
): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
  }
  const object = key && (await env.PEOPLE_MEDIA.get(key));
  if (!object) return new Response("Not found", { status: 404 });

  const storedType = object.httpMetadata?.contentType ?? "";
  // Only the types an upload may store. Anything else in the bucket is downloaded, never
  // rendered from this origin.
  const isInline = isAllowedImageType(storedType);
  return new Response(request.method === "HEAD" ? null : object.body, {
    headers: {
      "Content-Type": isInline ? storedType : "application/octet-stream",
      // Stops a browser re-sniffing the body into something executable.
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": isInline ? "inline" : "attachment",
      "Cache-Control": cache === "public" ? "public, max-age=3600" : "private, no-store",
      ETag: object.httpEtag,
    },
  });
}

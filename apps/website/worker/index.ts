// The site is static, and this is all of its code: it serves the people's
// photos out of the shared PEOPLE_MEDIA bucket, which `run_worker_first` in
// wrangler.jsonc sends every /people/ request here for. Everything else is
// dist/, which the asset handling serves without this Worker running.

export interface Env {
  ASSETS: Fetcher;
  PEOPLE_MEDIA: R2Bucket;
}

// The shape the people table's CHECK admits for `photo`, so a path that names
// no row's photo is refused before it costs a bucket read.
const PHOTO = /^\/people\/[a-z0-9][a-z0-9.-]*\.[a-z]+$/;

// Only the types the seed and any upload are allowed to store. Anything else
// in the bucket is downloaded, never rendered from this origin.
const INLINE_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);

const notFound = () => new Response("Not found", { status: 404 });

export async function servePhoto(request: Request, env: Env): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
  }
  const { pathname } = new URL(request.url);
  if (!PHOTO.test(pathname)) return notFound();

  const object = await env.PEOPLE_MEDIA.get(pathname.slice(1));
  if (!object) return notFound();

  const storedType = object.httpMetadata?.contentType ?? "";
  const isInline = INLINE_TYPES.has(storedType);
  return new Response(request.method === "HEAD" ? null : object.body, {
    headers: {
      "Content-Type": isInline ? storedType : "application/octet-stream",
      // Stops a browser re-sniffing the body into something executable.
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": isInline ? "inline" : "attachment",
      "Cache-Control": "public, max-age=3600",
      ETag: object.httpEtag,
    },
  });
}

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith("/people/")) return servePhoto(request, env);
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;

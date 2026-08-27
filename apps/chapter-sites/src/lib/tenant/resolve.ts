import { getChapterBySlug } from "../db/chapters";
import type { ChapterRow } from "../db/types";

export type Tenant =
  { kind: "global" } | { kind: "chapter"; chapter: ChapterRow } | { kind: "not_found"; slug: string };

/**
 * Derives the request's tenant from its Host header. `rootDomain` and
 * `globalSubdomain` come from wrangler vars so this stays environment-agnostic
 * (e.g. usable against a *.workers.dev preview host too, by matching only the
 * leftmost label).
 */
export async function resolveTenant(
  db: D1Database,
  host: string,
  rootDomain: string,
  globalSubdomain: string,
  devOverrideSlug?: string,
): Promise<Tenant> {
  const hostname = host.split(":")[0]?.toLowerCase() ?? "";
  const rootLower = rootDomain.toLowerCase();

  let slug: string;
  if (devOverrideSlug) {
    slug = devOverrideSlug.toLowerCase();
  } else if (hostname === rootLower || hostname === `www.${rootLower}`) {
    slug = "";
  } else if (hostname.endsWith(`.${rootLower}`)) {
    slug = hostname.slice(0, -(rootLower.length + 1));
  } else {
    // Non-production host (local dev, *.workers.dev preview): treat the
    // leftmost label as the slug so local testing can still exercise
    // per-chapter routing.
    slug = hostname.split(".")[0] ?? "";
  }

  if (slug === globalSubdomain.toLowerCase()) {
    return { kind: "global" };
  }

  if (!slug) {
    return { kind: "not_found", slug };
  }

  const chapter = await getChapterBySlug(db, slug);
  if (!chapter) {
    return { kind: "not_found", slug };
  }

  return { kind: "chapter", chapter };
}

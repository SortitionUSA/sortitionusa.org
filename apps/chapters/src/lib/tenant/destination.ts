import { getChapterById, getChapterBySlug } from "@sortitionusa/accounts/db/chapters";
import { WEBSITE_DESTINATION, WEBSITE_SITE, type HandoffTarget } from "@sortitionusa/accounts/auth/sso";
import { joinPath } from "@sortitionusa/accounts/accounts/join";
import type { ChapterRow, MagicLinkTokenRow } from "@sortitionusa/accounts/db/types";
import type { TenantOrigins } from "./urls";

/**
 * A site the accounts host signs people in to and sends them back to: a
 * chapter, or the main website (apps/website), which serves the global admin
 * pages and /join and signs in the way a chapter does (docs/auth.md).
 *
 * It travels as a query parameter — `chapter=<slug>`, or `site=website` —
 * because every request here arrives on the accounts host. So it is resolved,
 * never followed: a slug to an active chapter's row, `website` to the one
 * origin the environment names, and the origin to send the browser to is
 * built from that, not from the request. Anything else is no destination.
 */
export type Destination = { kind: "chapter"; chapter: ChapterRow } | { kind: "website" };

export async function destinationFrom(db: D1Database, params: URLSearchParams): Promise<Destination | null> {
  if (params.get("site") === WEBSITE_SITE) return { kind: "website" };
  const slug = params.get("chapter");
  const chapter = slug ? await getChapterBySlug(db, slug) : null;
  return chapter && chapter.status === "active" ? { kind: "chapter", chapter } : null;
}

/**
 * The destination a magic link recorded (api/auth/magic-link.ts): the website,
 * or a chapter that is still active, by its id. None names the accounts host.
 */
export async function recordedDestination(
  db: D1Database,
  recorded: { returnSite: MagicLinkTokenRow["return_site"]; returnChapterId: string | null },
): Promise<Destination | null> {
  if (recorded.returnSite === WEBSITE_SITE) return { kind: "website" };
  const chapter = recorded.returnChapterId ? await getChapterById(db, recorded.returnChapterId) : null;
  return chapter && chapter.status === "active" ? { kind: "chapter", chapter } : null;
}

/** The query naming a destination, as destinationFrom reads it. */
export function destinationParams(destination: Destination): Record<string, string> {
  return destination.kind === "website" ? WEBSITE_DESTINATION : { chapter: destination.chapter.slug };
}

export function destinationOrigin(destination: Destination, origins: TenantOrigins): string {
  return destination.kind === "website" ? origins.website() : origins.chapter(destination.chapter.slug);
}

/**
 * Where someone signed in goes when the chapter they were logging in to isn't theirs to enter:
 * its home page, signed out there, with the way to join it. A members-only chapter's is closed to
 * them, and sends whoever it turns away to log in, so they would go round forever: the website's
 * /join for it instead, or the members' home if it takes no members.
 */
export function refusedLocation(chapter: ChapterRow, origins: TenantOrigins): string {
  if (chapter.visibility === "public") return `${origins.chapter(chapter.slug)}/`;
  return `${origins.website()}${chapter.accepting_members ? joinPath(chapter.slug) : "/members"}`;
}

export function handoffTargetOf(destination: Destination): HandoffTarget {
  return destination.kind === "website"
    ? { kind: "website" }
    : { kind: "chapter", chapterId: destination.chapter.id };
}

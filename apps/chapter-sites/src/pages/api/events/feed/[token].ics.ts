import { env } from "cloudflare:workers";
import type { APIRoute } from "astro";
import { listActiveEvents } from "../../../../lib/db/events";
import { buildIcsFeed } from "../../../../lib/events/icsFeed";
import { resolveChapterTimezone } from "../../../../lib/time/timezones";
import { chapterHostname, siblingOrigin } from "../../../../lib/tenant/urls";
import { hashToken } from "../../../../lib/auth/tokens";
import { getCalendarFeedToken, touchCalendarFeedToken } from "../../../../lib/db/calendarFeeds";
import { getUserRoles } from "../../../../lib/db/roles";
import { hasChapterAccess } from "../../../../lib/rbac/authorize";

/**
 * One person's own feed for one chapter's calendar.
 *
 * The token in the path is the entire authorization — there is no session to
 * read, because the client fetching this is Google's server, not a browser.
 * That makes this URL a bearer credential, and everything below follows from
 * saying so plainly:
 *
 *  - It is looked up by sha256, never by the raw value, so the table holds
 *    nothing an attacker who reads it could replay.
 *  - The row's chapter must be *this* host's chapter. A token minted on one
 *    chapter presented on another is not a mistake to be forgiving about; it
 *    is the cross-tenant read this app's whole tenancy rule exists to stop.
 *  - The owner's role is re-checked on every fetch. This is the part a token
 *    table alone gets wrong: revoking someone's membership has to stop their
 *    calendar, and the admin doing the revoking will not know to go and
 *    delete a row for a URL they never saw. Authorization lives in the roles;
 *    the token only says who is asking.
 *
 * Every failure is the same 404. A token that is unknown, expired-by-role,
 * for another chapter, or simply mistyped must be indistinguishable, or the
 * response becomes an oracle for probing which tokens exist.
 */
export const GET: APIRoute = async ({ locals, params, url }) => {
  const tenant = locals.tenant;
  if (tenant.kind !== "chapter") return new Response("Not found", { status: 404 });

  const rawToken = params.token;
  if (!rawToken) return new Response("Not found", { status: 404 });

  const { chapter } = tenant;
  const hashed = await hashToken(rawToken);
  const row = await getCalendarFeedToken(env.DB, hashed);
  if (!row || row.chapter_id !== chapter.id) return new Response("Not found", { status: 404 });

  // The live check. `hasChapterAccess` is the same question the middleware
  // asks to let someone past a members-only chapter's front page, so a feed
  // can never outlive the membership that justified it.
  const roles = await getUserRoles(env.DB, row.user_id);
  if (!hasChapterAccess(roles, chapter.id)) return new Response("Not found", { status: 404 });

  const events = await listActiveEvents(env.DB, chapter.id);
  const ics = buildIcsFeed({
    chapter,
    events,
    timezone: resolveChapterTimezone(chapter.timezone),
    rootDomain: env.ROOT_DOMAIN,
    // Not `url.origin`: the request reaches the Worker as http:// after the
    // static-assets hop, and these links are read inside a calendar entry
    // long after the fetch that produced them. See CROSS_HOST_SCHEME.
    origin: siblingOrigin(url, chapterHostname(chapter.slug, env.ROOT_DOMAIN)),
  });

  // Recorded after the feed is built, so a fetch that failed to render isn't
  // reported back to the owner as a successful sync. Awaited rather than
  // deferred: it is one UPDATE, and the page that shows it is the only
  // evidence the owner has that the subscription is working.
  await touchCalendarFeedToken(env.DB, hashed);

  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `inline; filename="${chapter.slug}.ics"`,
      // Never shared or stored: this body is one member's view of a chapter
      // that may have closed itself to everyone else.
      "Cache-Control": "private, no-store",
    },
  });
};

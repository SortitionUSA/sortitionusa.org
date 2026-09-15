import { env } from "cloudflare:workers";
import type { APIRoute } from "astro";
import { listActiveEvents } from "../../../lib/db/events";
import { buildIcsFeed } from "../../../lib/events/icsFeed";
import { resolveChapterTimezone } from "../../../lib/time/timezones";
import { chapterHostname, siblingOrigin } from "../../../lib/tenant/urls";

/**
 * A public chapter's calendar, as a feed anyone may subscribe to.
 *
 * No session is read, and that is the point rather than an oversight: Google
 * fetches a subscribed calendar from its own servers with no cookie, so a
 * feed that required one would sync exactly once — at the moment a browser
 * followed the link — and never again.
 *
 * Which is precisely why this answers for public chapters only. On a
 * members-only chapter the same URL would hand the calendar to anyone who
 * asked, undoing the visibility setting through a door the middleware's gate
 * doesn't cover (it guards the four page paths, not /api). Members of such a
 * chapter get a personal URL instead — see ./feed/[token].ics.ts.
 *
 * The 404 is deliberate over a 403: a chapter that has closed itself should
 * not confirm to an anonymous caller that it has a calendar to ask about.
 */
export const GET: APIRoute = async ({ locals, url }) => {
  const tenant = locals.tenant;
  if (tenant.kind !== "chapter") return new Response("Not found", { status: 404 });

  const { chapter } = tenant;
  if (chapter.visibility !== "public") return new Response("Not found", { status: 404 });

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

  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      // Inline, not an attachment: a subscribing client is fetching a
      // document to read, and `attachment` makes a browser following the same
      // link download a file it will never re-check instead.
      "Content-Disposition": `inline; filename="${chapter.slug}.ics"`,
      // Short, because the feed's whole job is to be re-read. Long enough that
      // a client polling harder than we asked doesn't rebuild it every time.
      "Cache-Control": "public, max-age=900",
    },
  });
};

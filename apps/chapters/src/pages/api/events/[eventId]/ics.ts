import { env } from "cloudflare:workers";
import type { APIRoute } from "astro";
import { canSeeChapter } from "@sortitionusa/accounts/rbac/authorize";
import { getEventById } from "../../../../lib/db/events";
import { expandOccurrences } from "../../../../lib/events/occurrences";
import { resolveChapterTimezone } from "../../../../lib/time/timezones";
import { buildIcsCalendar } from "../../../../lib/events/ics";

export const GET: APIRoute = async ({ params, url, locals }) => {
  const tenant = locals.tenant;
  if (tenant.kind !== "chapter") return new Response("Not found", { status: 404 });

  if (!canSeeChapter(locals.roles, tenant.chapter)) return new Response("Not found", { status: 404 });

  const eventId = params.eventId;
  const dateParam = url.searchParams.get("date");
  if (!eventId || !dateParam || !/^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
    return new Response("Bad request", { status: 400 });
  }

  const event = await getEventById(env.DB, eventId);
  if (!event || event.chapter_id !== tenant.chapter.id || event.status !== "active") {
    return new Response("Not found", { status: 404 });
  }

  // Widen the search window by a day on each side since a wall-clock
  // occurrence, once converted to UTC, can land just outside the UTC
  // calendar day matching `dateParam`.
  const dayMs = 24 * 60 * 60 * 1000;
  const rangeStart = new Date(new Date(`${dateParam}T00:00:00Z`).getTime() - dayMs);
  const rangeEnd = new Date(new Date(`${dateParam}T23:59:59Z`).getTime() + dayMs);

  const occurrence = expandOccurrences(event, tenant.chapter.timezone, rangeStart, rangeEnd).find(
    (o) => o.date === dateParam,
  );
  if (!occurrence) return new Response("Not found", { status: 404 });

  const location =
    event.location_type === "meeting_location"
      ? `${tenant.chapter.display_name} meeting location — see ${url.origin}/`
      : (event.location_text ?? "");

  const ics = buildIcsCalendar({
    event,
    occurrence,
    timezone: resolveChapterTimezone(tenant.chapter.timezone),
    location,
    rootDomain: env.ROOT_DOMAIN,
  });

  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${event.id}-${dateParam}.ics"`,
    },
  });
};

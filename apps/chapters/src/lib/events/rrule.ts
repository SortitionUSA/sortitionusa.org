import type { EventRow } from "@sortitionusa/accounts/db/types";
import { zonedTimeToUtc } from "./occurrences";

/**
 * An event's recurrence as one RRULE.
 *
 * Every anchor the schema allows has exactly one spelling here and no second
 * reading of it, which is the whole reason `month_end` exists: the rules a
 * calendar applies are RRULE's, so a pattern we can store but not spell is a
 * pattern whose subscribed copy disagrees with the website. The write path
 * (src/lib/events/recurrencePattern.ts) only offers patterns that land in this
 * function, and tests/unit/rrule.spec.ts re-expands what it produces and
 * checks it against expandOccurrences date for date.
 */

const WEEKDAY_CODES = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];

/**
 * When the series stops, as the UTC instant RFC 5545 requires.
 *
 * UNTIL has to be UTC whenever DTSTART carries a TZID, and it is inclusive —
 * so this is the last moment of the end date in the chapter's own zone, which
 * is the same boundary expandOccurrences applies when it compares wall-clock
 * dates.
 */
function untilStamp(endDate: string, timezone: string): string {
  const endOfDay = new Date(zonedTimeToUtc(endDate, "23:59", timezone).getTime() + 59_000);
  return endOfDay
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
}

/** The RRULE for an event, or null when it doesn't repeat. */
export function recurrenceRule(event: EventRow, timezone: string): string | null {
  if (event.recurrence_type === "none") return null;

  const parts = ["FREQ=MONTHLY"];
  if (event.recurrence_type === "quarterly") parts.push("INTERVAL=3");

  if (
    event.recurrence_anchor === "weekday" &&
    event.recurrence_weekday !== null &&
    event.recurrence_ordinal !== null
  ) {
    parts.push(`BYDAY=${event.recurrence_ordinal}${WEEKDAY_CODES[event.recurrence_weekday]}`);
  } else if (event.recurrence_anchor === "month_end") {
    parts.push("BYMONTHDAY=-1");
  } else {
    parts.push(`BYMONTHDAY=${Number(event.start_date.slice(8, 10))}`);
  }

  if (event.recurrence_end_date) parts.push(`UNTIL=${untilStamp(event.recurrence_end_date, timezone)}`);

  return parts.join(";");
}

/**
 * A wall-clock stamp for `DTSTART;TZID=`.
 *
 * An RRULE repeats a local time, not an instant: a series at 18:30 in New York
 * is 22:30Z for half the year and 23:30Z for the other half, so anchoring the
 * rule to UTC would walk every meeting an hour twice a year. The TZID this
 * pairs with is why the calendar carries a VTIMEZONE.
 */
export function localStamp(date: string, time: string): string {
  return `${date.replace(/-/g, "")}T${time.replace(":", "")}00`;
}

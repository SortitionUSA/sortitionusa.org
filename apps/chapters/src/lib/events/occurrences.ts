import type { EventRow } from "@sortitionusa/accounts/db/types";
import { resolveChapterTimezone } from "../time/timezones";

export interface Occurrence {
  date: string; // YYYY-MM-DD wall-clock date of this occurrence
  startUtc: Date;
  endUtc: Date;
}

const MAX_OCCURRENCES = 24;

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function daysInMonth(year: number, month: number): number {
  // Day 0 of the *next* month is the last day of `month` (1-indexed).
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function clampedMonthDate(year: number, month: number, day: number): string {
  const clamped = Math.min(day, daysInMonth(year, month));
  return `${year}-${pad(month)}-${pad(clamped)}`;
}

function weekdayInMonth(year: number, month: number, weekday: number, ordinal: number): string {
  const dim = daysInMonth(year, month);
  const matches: number[] = [];
  for (let day = 1; day <= dim; day++) {
    if (new Date(Date.UTC(year, month - 1, day)).getUTCDay() === weekday) matches.push(day);
  }
  const index = ordinal === -1 ? matches.length - 1 : ordinal - 1;
  const day = matches[Math.min(Math.max(index, 0), matches.length - 1)] ?? matches[matches.length - 1]!;
  return `${year}-${pad(month)}-${pad(day)}`;
}

function getTimeZoneOffsetMs(date: Date, timeZone: string): number {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const parts: Record<string, string> = {};
  for (const part of dtf.formatToParts(date)) {
    if (part.type !== "literal") parts[part.type] = part.value;
  }
  const asUtc = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour),
    Number(parts.minute),
    Number(parts.second),
  );
  return asUtc - date.getTime();
}

/** Converts a wall-clock date+time in `timeZone` to the equivalent UTC instant. */
export function zonedTimeToUtc(dateStr: string, timeStr: string, timeZone: string): Date {
  const [year, month, day] = dateStr.split("-").map(Number) as [number, number, number];
  const [hour, minute] = timeStr.split(":").map(Number) as [number, number];
  const naiveUtcMs = Date.UTC(year, month - 1, day, hour, minute);
  const offset = getTimeZoneOffsetMs(new Date(naiveUtcMs), timeZone);
  return new Date(naiveUtcMs - offset);
}

/**
 * Expands an event into concrete occurrences overlapping [rangeStart, rangeEnd].
 * `date` recurrence repeats on the same day-of-month, `month_end` on the last
 * day of each month, and `weekday` on the Nth (or last, ordinal -1) weekday.
 * Stops at `recurrence_end_date`, the range's end, or a hard cap on total
 * occurrences considered, whichever comes first.
 *
 * Each of those is one RRULE and no second reading of it — see
 * src/lib/events/rrule.ts, which the feed publishes and
 * tests/unit/rrule.spec.ts holds to producing exactly these dates.
 */
export function expandOccurrences(
  event: EventRow,
  timezone: string,
  rangeStart: Date,
  rangeEnd: Date,
): Occurrence[] {
  // Resolved once, not per occurrence: an id ICU doesn't recognize makes
  // Intl.DateTimeFormat throw, and this runs during the render of a chapter's
  // public home page. See resolveChapterTimezone for why that's a fallback
  // rather than a throw.
  const zone = resolveChapterTimezone(timezone);
  const occurrences: Occurrence[] = [];
  const step = event.recurrence_type === "quarterly" ? 3 : event.recurrence_type === "monthly" ? 1 : 0;

  const [startYear, startMonth] = event.start_date.split("-").map(Number) as [number, number];
  const startDay = Number(event.start_date.split("-")[2]);

  let year = startYear;
  let month = startMonth;

  // Fast-forward to the requested window before iterating. MAX_OCCURRENCES
  // bounds the loop, so counting from start_date would exhaust the budget on
  // a long-running series and return nothing — a monthly event created two
  // years ago would silently vanish from the calendar entirely.
  if (step > 0) {
    const monthsFromStart =
      (rangeStart.getUTCFullYear() - year) * 12 + (rangeStart.getUTCMonth() + 1 - month);
    if (monthsFromStart > 0) {
      const periodsToSkip = Math.floor(monthsFromStart / step);
      const absoluteMonth = month - 1 + periodsToSkip * step;
      year += Math.floor(absoluteMonth / 12);
      month = (absoluteMonth % 12) + 1;
    }
  }

  // An anchor only applies to recurring events; a one-off keeps the exact date
  // the organizer picked, per the schema's contract.
  const recurring = event.recurrence_type !== "none";
  const useWeekdayAnchor =
    recurring &&
    event.recurrence_anchor === "weekday" &&
    event.recurrence_weekday !== null &&
    event.recurrence_ordinal !== null;
  // Day 31 clamped by the month's length *is* the last day of the month, so
  // month_end needs no arithmetic of its own.
  const useMonthEnd = recurring && event.recurrence_anchor === "month_end";

  for (let count = 0; count < MAX_OCCURRENCES; count++) {
    const dateStr = useWeekdayAnchor
      ? weekdayInMonth(year, month, event.recurrence_weekday!, event.recurrence_ordinal!)
      : clampedMonthDate(year, month, useMonthEnd ? 31 : startDay);

    if (event.recurrence_end_date && dateStr > event.recurrence_end_date) break;

    const startUtc = zonedTimeToUtc(dateStr, event.start_time, zone);
    const endUtc = new Date(startUtc.getTime() + event.duration_minutes * 60_000);

    if (endUtc >= rangeStart && startUtc <= rangeEnd) {
      occurrences.push({ date: dateStr, startUtc, endUtc });
    }

    if (event.recurrence_type === "none" || startUtc > rangeEnd) break;

    month += step;
    while (month > 12) {
      month -= 12;
      year += 1;
    }
  }

  return occurrences;
}

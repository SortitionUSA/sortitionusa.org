/**
 * The month grid behind a chapter's events calendar.
 *
 * Everything here is pure string and date arithmetic on wall-clock dates in
 * the chapter's own zone, because that is what a calendar shows: an event at
 * 7pm on the 14th belongs in the 14th's cell for every reader, wherever they
 * are and whatever the underlying instant is in UTC. The one function that
 * needs a real instant, `todayInZone`, converts it to a wall-clock date before
 * anything else uses it.
 */

/** A month, as `YYYY-MM`. */
export type MonthKey = string;

/** A wall-clock date, as `YYYY-MM-DD`. */
export type DateKey = string;

const MONTH_PATTERN = /^(\d{4})-(\d{2})$/;

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function parts(date: Date, timeZone: string): Record<string, string> {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const out: Record<string, string> = {};
  for (const part of formatter.formatToParts(date)) {
    if (part.type !== "literal") out[part.type] = part.value;
  }
  return out;
}

/** The wall-clock date it is right now in `timeZone`. */
export function todayInZone(now: Date, timeZone: string): DateKey {
  const p = parts(now, timeZone);
  return `${p.year}-${p.month}-${p.day}`;
}

export function monthOf(date: DateKey): MonthKey {
  return date.slice(0, 7);
}

/**
 * The month a calendar should open on.
 *
 * `value` is a query parameter, so it is believed only in the exact shape a
 * month takes — anything else falls back to the current month rather than
 * erroring. A garbled `?month=` is a stale bookmark or a crawler, not a
 * request to show an error page, and an unchecked value would reach
 * Intl.DateTimeFormat and throw on the chapter's public calendar.
 */
export function resolveMonth(value: string | null, fallback: MonthKey): MonthKey {
  if (!value) return fallback;
  const match = MONTH_PATTERN.exec(value);
  if (!match) return fallback;
  const month = Number(match[2]);
  if (month < 1 || month > 12) return fallback;
  return value;
}

export function shiftMonth(month: MonthKey, delta: number): MonthKey {
  const [year, monthNumber] = month.split("-").map(Number) as [number, number];
  const absolute = year * 12 + (monthNumber - 1) + delta;
  return `${Math.floor(absolute / 12)}-${pad((((absolute % 12) + 12) % 12) + 1)}`;
}

export function daysInMonth(month: MonthKey): number {
  const [year, monthNumber] = month.split("-").map(Number) as [number, number];
  // Day 0 of the *next* month is the last day of this one.
  return new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
}

/** The first and last wall-clock dates of a month, inclusive. */
export function monthBounds(month: MonthKey): { first: DateKey; last: DateKey } {
  return { first: `${month}-01`, last: `${month}-${pad(daysInMonth(month))}` };
}

/** Sunday first, matching the weekday order the event form already uses. */
export const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/**
 * The month as rows of seven cells, padded with nulls so every row is a full
 * week. Padding with nulls rather than with the neighbouring months' dates
 * keeps the grid from implying that a day outside this month has been checked
 * for events — nothing was expanded for it.
 */
export function monthWeeks(month: MonthKey): (DateKey | null)[][] {
  const [year, monthNumber] = month.split("-").map(Number) as [number, number];
  const leading = new Date(Date.UTC(year, monthNumber - 1, 1)).getUTCDay();
  const total = daysInMonth(month);

  const cells: (DateKey | null)[] = Array.from({ length: leading }, () => null);
  for (let day = 1; day <= total; day++) cells.push(`${month}-${pad(day)}`);
  while (cells.length % 7 !== 0) cells.push(null);

  const weeks: (DateKey | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

export function formatMonth(month: MonthKey): string {
  const [year, monthNumber] = month.split("-").map(Number) as [number, number];
  return new Intl.DateTimeFormat("en-US", {
    // The label names a month, not an instant, so it is formatted in UTC —
    // the zone the date was constructed in — and never in the chapter's.
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  }).format(new Date(Date.UTC(year, monthNumber - 1, 1)));
}

/** The day number a cell shows, without re-parsing the date at the call site. */
export function dayOfMonth(date: DateKey): number {
  return Number(date.slice(8, 10));
}

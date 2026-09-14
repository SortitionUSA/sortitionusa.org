import type { RecurrenceAnchor } from "../db/types";

/**
 * How a repeating event finds its date each month.
 *
 * One question, not three. The row stores an anchor, a weekday and an ordinal,
 * but a start date already answers two of them: 14 September 2026 is the second
 * Monday, and nothing else. Asking the organizer to restate that let them state
 * it wrong — a series whose first occurrence fell on a weekday their own start
 * date wasn't.
 *
 * So the form asks the one thing the date can't say: whether the series follows
 * the number on the calendar, the weekday's position in the month, or the end
 * of the month. The rest is read off the date, here — the labels the form
 * renders and the anchor the action stores come from the same two functions.
 */
export type RecurrencePattern = "date" | "weekday" | "last";

export interface RecurrencePatternOption {
  value: RecurrencePattern;
  label: string;
}

/**
 * Spelled out rather than taken from Intl: this runs in a Worker and in a
 * browser, and the two have to name the same day the same way.
 */
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

interface CalendarDate {
  year: number;
  month: number;
  day: number;
}

function daysInMonth(year: number, month: number): number {
  // Day 0 of the *next* month is the last day of this one (month is 1-indexed).
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function parseDate(date: string | null): CalendarDate | null {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const [year, month, day] = date.split("-").map(Number) as [number, number, number];
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return null;
  return { year, month, day };
}

function weekdayOf(at: CalendarDate): number {
  return new Date(Date.UTC(at.year, at.month - 1, at.day)).getUTCDay();
}

/** The 1-based position of the date's weekday within its month: the 2nd Tuesday. */
function positionOf(at: CalendarDate): number {
  return Math.floor((at.day - 1) / 7) + 1;
}

/** Whether no later date in the month falls on the same weekday. */
function isLastOfItsWeekday(at: CalendarDate): boolean {
  return at.day + 7 > daysInMonth(at.year, at.month);
}

function ordinal(n: number): string {
  const teens = n % 100;
  if (teens >= 11 && teens <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
}

/**
 * The patterns a start date can actually follow, in the order they're offered.
 *
 * A date either is the last of its weekday or it isn't, so "last of the month"
 * is on offer only where choosing it keeps the series on the date the organizer
 * picked. A fifth Tuesday is the last one by definition and has no position of
 * its own in the column (`recurrence_ordinal IN (1, 2, 3, 4, -1)`), so such a
 * date is offered the last and not a position.
 *
 * With no date yet, examples stand in for the answers — which is also what a
 * browser running no scripts is left holding: every pattern, generically named.
 */
export function recurrencePatternOptions(date: string | null): RecurrencePatternOption[] {
  const at = parseDate(date);
  if (!at) {
    return [
      { value: "date", label: "Same day of the month (e.g. the 14th)" },
      { value: "weekday", label: "Same weekday position (e.g. 2nd Tuesday)" },
      { value: "last", label: "Last of the month (e.g. last Tuesday)" },
    ];
  }

  const weekday = WEEKDAYS[weekdayOf(at)];
  const position = positionOf(at);
  const options: RecurrencePatternOption[] = [
    { value: "date", label: `Same day of the month (the ${ordinal(at.day)})` },
  ];
  if (position <= 4) {
    options.push({ value: "weekday", label: `Same weekday position (${ordinal(position)} ${weekday})` });
  }
  if (isLastOfItsWeekday(at)) {
    options.push({ value: "last", label: `Last of the month (last ${weekday})` });
  }
  return options;
}

/**
 * The pattern to hold onto when the date changes under a choice already made.
 *
 * Changing the date can take an answer off the table: a series repeating on the
 * last Sunday has nothing to follow once the date is a second Monday. What it
 * doesn't change is what the organizer meant. "Same weekday position" and "last
 * of the month" are one intent — repeat by weekday — split only by whether the
 * month has a fifth one, so each falls back to the other before falling back to
 * the day of the month. Every date can follow its own day of the month, so this
 * always lands somewhere.
 */
const FALLBACKS: Record<RecurrencePattern, RecurrencePattern[]> = {
  date: ["date"],
  weekday: ["weekday", "last", "date"],
  last: ["last", "weekday", "date"],
};

export function nearestOfferedPattern(pattern: string, date: string | null): RecurrencePattern {
  const offered = new Set(recurrencePatternOptions(date).map((option) => option.value));
  const preference = FALLBACKS[pattern as RecurrencePattern] ?? ["date"];
  return preference.find((candidate) => offered.has(candidate)) ?? "date";
}

/** Whether the form would have offered this pattern for this date. */
export function isOfferedPattern(pattern: RecurrencePattern, date: string): boolean {
  return recurrencePatternOptions(date).some((option) => option.value === pattern);
}

/** The anchor, weekday and ordinal a pattern stores for a given date. */
export function recurrenceFromPattern(
  pattern: RecurrencePattern,
  date: string,
): { anchor: RecurrenceAnchor; weekday: number | null; ordinal: number | null } {
  const at = parseDate(date);
  if (pattern === "date" || !at) return { anchor: "date", weekday: null, ordinal: null };
  if (pattern === "last") return { anchor: "weekday", weekday: weekdayOf(at), ordinal: -1 };

  const position = positionOf(at);
  return { anchor: "weekday", weekday: weekdayOf(at), ordinal: position > 4 ? -1 : position };
}

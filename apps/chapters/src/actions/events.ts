import { ActionError } from "astro:actions";
import { z } from "astro:schema";
import { db, defineChapterAction } from "./_shared";
import { cancelEvent, createEvent } from "../lib/db/events";
import { updateChapterDesign } from "@sortitionusa/accounts/db/chapters";
import { isOfferedDuration } from "../lib/events/durations";
import { isOfferedPattern, recurrenceFromPattern } from "../lib/events/recurrencePattern";
import { parseGoogleCalendarInput, verifyGoogleCalendarReachable } from "../lib/events/googleCalendar";
import { findLumaCalendarId } from "../lib/events/luma";

export const create = defineChapterAction("chapter.events.create", {
  input: z.object({
    title: z.string().min(1).max(200),
    // A blank textarea arrives as null.
    description: z
      .string()
      .max(4000)
      .nullish()
      .transform((v) => v ?? ""),
    recurrenceType: z.enum(["none", "monthly", "quarterly"]),
    // The weekday and the ordinal the row stores are not posted: the start
    // date says both, and a form that asks for them can contradict it. See
    // lib/events/recurrencePattern.ts.
    recurrencePattern: z.enum(["date", "weekday", "last", "month_end"]).default("date"),
    recurrenceEndDate: z.string().nullable().default(null),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    startTime: z.string().regex(/^\d{2}:\d{2}$/),
    // Must stay a plain number schema: Astro only coerces a form field to a
    // number when the unwrapped validator is a ZodNumber, so a union of the
    // twelve offered literals would receive the raw string and fail every
    // submission. Membership of DURATION_OPTIONS is checked in the handler
    // instead.
    durationMinutes: z
      .number()
      .int()
      .positive()
      .max(24 * 60),
    locationType: z.enum(["custom", "meeting_location"]),
    locationText: z.string().max(500).nullable().default(null),
  }),
  handler: async (input, context, chapter) => {
    // The form offers a fixed list, so the action accepts that list. A select
    // narrowing what a person can pick while the action takes any number is a
    // restriction that exists only in the browser.
    if (!isOfferedDuration(input.durationMinutes)) {
      throw new ActionError({ code: "BAD_REQUEST", message: "Choose a duration from the list." });
    }

    // Which patterns exist depends on the date: only a date that is the last
    // Tuesday of its month can repeat on the last Tuesday. The form offers the
    // ones that fit, so the action accepts those and no others — a narrowing
    // that holds only in the browser is not one.
    const recurring = input.recurrenceType !== "none";
    if (recurring && !isOfferedPattern(input.recurrencePattern, input.startDate)) {
      throw new ActionError({
        code: "BAD_REQUEST",
        message: "Choose a repeat pattern that fits the date.",
      });
    }

    // A one-off keeps the exact date that was picked, so it stores no anchor
    // at all — the same contract expandOccurrences reads.
    const recurrence = recurring
      ? recurrenceFromPattern(input.recurrencePattern, input.startDate)
      : { anchor: "date" as const, weekday: null, ordinal: null };

    const event = await createEvent(db(context), {
      chapterId: chapter.id,
      title: input.title,
      description: input.description,
      recurrenceType: input.recurrenceType,
      recurrenceAnchor: recurrence.anchor,
      recurrenceWeekday: recurrence.weekday,
      recurrenceOrdinal: recurrence.ordinal,
      recurrenceEndDate: input.recurrenceEndDate,
      startDate: input.startDate,
      startTime: input.startTime,
      durationMinutes: input.durationMinutes,
      locationType: input.locationType,
      locationText: input.locationText,
      createdBy: context.locals.user!.id,
    });

    return { success: true as const, eventId: event.id };
  },
});

export const cancel = defineChapterAction("chapter.events.cancel", {
  input: z.object({ eventId: z.string() }),
  handler: async (input, context, chapter) => {
    await cancelEvent(db(context), input.eventId, chapter.id);
    return { success: true as const };
  },
});

/**
 * Sets, or clears, the Google Calendar and the Luma calendar this chapter's events live on.
 *
 * An empty field clears its calendar — the field doubles as its own "disconnect"
 * control, which is why the schema accepts "" rather than requiring a
 * non-empty link. A non-empty one is believed only once two things are both
 * true: it parses to a calendar id at all (parseGoogleCalendarInput), and
 * that id's feed is actually fetchable with no credentials
 * (verifyGoogleCalendarReachable) — the live check that stands in for "is
 * this calendar usable," since there is no ownership to verify with no OAuth
 * involved, only reachability. That check is made only of a changed id, so Google
 * being unreachable doesn't stop the Luma calendar being saved. A Luma calendar's
 * public link is looked up for its id (findLumaCalendarId); an id or embed code is
 * taken as it is, since Luma's embed answers the same for a calendar that doesn't exist.
 */
export const setCalendar = defineChapterAction("chapter.events.calendar.edit", {
  input: z.object({
    googleCalendarUrl: z
      .string()
      .max(2000)
      .nullish()
      .transform((v) => (v ?? "").trim()),
    lumaCalendar: z
      .string()
      .max(2000)
      .nullish()
      .transform((v) => (v ?? "").trim()),
  }),
  handler: async (input, context, chapter) => {
    const googleCalendarId = parseGoogleCalendarInput(input.googleCalendarUrl);
    if (input.googleCalendarUrl && !googleCalendarId) {
      throw new ActionError({
        code: "BAD_REQUEST",
        message: "That doesn't look like a Google Calendar link or id.",
      });
    }
    const lumaCalendarId = await findLumaCalendarId(input.lumaCalendar);
    if (input.lumaCalendar && !lumaCalendarId) {
      throw new ActionError({
        code: "BAD_REQUEST",
        message: "Couldn't find that Luma calendar. Check its link, or paste its embed code instead.",
      });
    }
    if (
      googleCalendarId &&
      googleCalendarId !== chapter.google_calendar_id &&
      !(await verifyGoogleCalendarReachable(googleCalendarId))
    ) {
      throw new ActionError({
        code: "BAD_REQUEST",
        message:
          "Couldn't read that calendar. Make sure it's shared publicly: in Google Calendar, " +
          'under Settings for this calendar, enable "Make available to public."',
      });
    }

    await updateChapterDesign(db(context), chapter.id, { googleCalendarId, lumaCalendarId });
    return { success: true as const };
  },
});

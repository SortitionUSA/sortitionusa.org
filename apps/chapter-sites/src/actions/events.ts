import { defineAction, ActionError } from "astro:actions";
import { z } from "astro:schema";
import { db, requireChapterCapability } from "./_shared";
import { cancelEvent, createEvent } from "../lib/db/events";

export const create = defineAction({
  accept: "form",
  input: z.object({
    title: z.string().min(1).max(200),
    // See the note in ./design.ts — a blank textarea arrives as null.
    description: z
      .string()
      .max(4000)
      .nullish()
      .transform((v) => v ?? ""),
    recurrenceType: z.enum(["none", "monthly", "quarterly"]),
    recurrenceAnchor: z.enum(["date", "weekday"]).default("date"),
    recurrenceWeekday: z.number().min(0).max(6).nullable().default(null),
    // Must stay a plain number schema: Astro's form parsing only coerces a
    // field to a number when the unwrapped validator is a ZodNumber, so a
    // union-of-literals here would receive the raw string and always fail
    // validation — silently killing every event submission. The exact
    // allowed values are checked in the handler instead.
    recurrenceOrdinal: z.coerce.number().int().min(-1).max(4).nullable().default(null),
    recurrenceEndDate: z.string().nullable().default(null),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    startTime: z.string().regex(/^\d{2}:\d{2}$/),
    durationMinutes: z
      .number()
      .int()
      .positive()
      .max(24 * 60),
    locationType: z.enum(["custom", "meeting_location"]),
    locationText: z.string().max(500).nullable().default(null),
  }),
  handler: async (input, context) => {
    const chapter = requireChapterCapability(context, "chapter.events.manage");

    const ORDINALS = [1, 2, 3, 4, -1];
    if (input.recurrenceType !== "none" && input.recurrenceAnchor === "weekday") {
      if (
        input.recurrenceWeekday === null ||
        input.recurrenceOrdinal === null ||
        !ORDINALS.includes(input.recurrenceOrdinal)
      ) {
        throw new ActionError({
          code: "BAD_REQUEST",
          message: "Weekday-based recurrence requires a weekday and a valid ordinal.",
        });
      }
    }

    const event = await createEvent(db(context), {
      chapterId: chapter.id,
      title: input.title,
      description: input.description,
      recurrenceType: input.recurrenceType,
      recurrenceAnchor: input.recurrenceAnchor,
      recurrenceWeekday: input.recurrenceWeekday,
      recurrenceOrdinal: input.recurrenceOrdinal,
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

export const cancel = defineAction({
  accept: "form",
  input: z.object({ eventId: z.string() }),
  handler: async (input, context) => {
    const chapter = requireChapterCapability(context, "chapter.events.manage");
    await cancelEvent(db(context), input.eventId, chapter.id);
    return { success: true as const };
  },
});

import { z } from "astro:schema";
import { db, defineChapterAction, requireUser } from "./_shared";
import { generateToken, hashToken } from "@sortitionusa/accounts/auth/tokens";
import { deleteCalendarFeedToken, upsertCalendarFeedToken } from "../lib/db/calendarFeeds";
import { personalFeedPath } from "../lib/events/subscribe";

/**
 * Minting and revoking a personal calendar-feed URL.
 *
 * Both take no input beyond the form's own submission: whose feed this is
 * comes from the session and the chapter from the host, never from a field.
 * A `userId` input here would be the same defeat `defineUserAction`'s doc
 * warns about — a form field naming whose calendar to hand out.
 */
const noInput = z.object({});

/**
 * Issues a new feed URL, replacing any the caller already had for this
 * chapter.
 *
 * The raw token is returned to the caller and never stored — only its
 * sha256 reaches the table. That is what makes the page able to show the URL
 * exactly once: this return value is the only time it exists anywhere we
 * control, and the reason "regenerate" is the answer to losing it.
 */
export const create = defineChapterAction("chapter.calendar.subscribe", {
  input: noInput,
  handler: async (_input, context, chapter) => {
    const user = requireUser(context);
    const token = generateToken();
    await upsertCalendarFeedToken(db(context), user.id, chapter.id, await hashToken(token));
    return { path: personalFeedPath(token) };
  },
});

/**
 * Drops the caller's feed URL for this chapter, which stops any calendar
 * already subscribed to it at the next fetch.
 *
 * Scoped to the caller's own row by user id from the session — an admin
 * revoking *someone else's* feed is a different action with a different
 * capability, and cancelling their membership already achieves it, because
 * the feed route re-checks the role on every fetch.
 */
export const revoke = defineChapterAction("chapter.calendar.subscribe", {
  input: noInput,
  handler: async (_input, context, chapter) => {
    const user = requireUser(context);
    await deleteCalendarFeedToken(db(context), user.id, chapter.id);
    return { revoked: true };
  },
});

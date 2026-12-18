// The organization's Google calendars, as the Squarespace site's /calendar-1 embedded them, on the
// members' home (src/pages/members/index.astro).

export const GOOGLE_CALENDAR_ORIGIN = "https://calendar.google.com";

export const CALENDAR_EMBED = `${GOOGLE_CALENDAR_ORIGIN}/calendar/embed?src=c_oudcpsfq8dv15shquv78ohk08k%40group.calendar.google.com&src=cfua58ecb62a937c3cea1cd0a18269439caa69fadd82a41d885d0ad87e3fe3%40group.calendar.google.com`;

export const CALENDAR_SUBSCRIBE = `${GOOGLE_CALENDAR_ORIGIN}/calendar?cid=Y19vdWRjcHNmcThkdjE1c2hxdXY3OG9oazA4a0Bncm91cC5jYWxlbmRhci5nb29nbGUuY29t`;

/**
 * Booking a meeting with the organization: an intro meeting, or one about starting a chapter. The
 * address is packages/astro's, which the members' menu links to as well.
 */
export { INTRO_MEETING as MEETING } from "@sortitionusa/astro/organization/meeting";

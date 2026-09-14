/**
 * The URLs that turn a chapter's calendar into a subscription.
 *
 * Three spellings of one feed, because the clients disagree about what they
 * accept — and one of them, `webcal:`, is what makes the difference between a
 * calendar that stays in step and a one-time import.
 */

/** Where a chapter's anonymous feed lives. Public chapters only — see the route. */
export const PUBLIC_FEED_PATH = "/api/events/feed.ics";

/** Where one person's own feed lives. The token is the authorization. */
export function personalFeedPath(token: string): string {
  return `/api/events/feed/${encodeURIComponent(token)}.ics`;
}

/**
 * The same URL under the `webcal:` scheme.
 *
 * `webcal:` is not a transport — a client rewrites it to https before
 * fetching. What it does is tell the operating system, and Google, that the
 * URL is a calendar to *follow* rather than a file to download. Handing
 * Google an https URL imports today's events once and never updates; handing
 * it a webcal URL creates a subscription it re-fetches. Live syncing is this
 * one substitution.
 */
export function webcalUrl(origin: string, path: string): string {
  return `webcal://${originHost(origin)}${path}`;
}

/**
 * The host and port of an origin, without the scheme.
 *
 * Built by parsing rather than by trimming a prefix: the dev server serves
 * these tenants over http on a non-default port, and a `webcal://` URL that
 * dropped the port would point at nothing.
 */
function originHost(origin: string): string {
  return new URL(origin).host;
}

/**
 * Google Calendar's "add by URL" screen, pre-filled with this feed.
 *
 * `cid` carries the webcal URL. Google resolves it, subscribes, and polls on
 * its own schedule from then on — the feed's REFRESH-INTERVAL is a request,
 * not a promise, and Google is explicit that it may take hours.
 */
export function googleCalendarSubscribeUrl(webcal: string): string {
  return `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`;
}

export interface FeedLinks {
  /** The plain https URL, for pasting into anything that asks for one. */
  https: string;
  /** The same feed as a subscription, for the OS and for Google. */
  webcal: string;
  /** Google Calendar's add-by-URL screen. */
  google: string;
}

export function feedLinks(origin: string, path: string): FeedLinks {
  const webcal = webcalUrl(origin, path);
  return { https: `${origin}${path}`, webcal, google: googleCalendarSubscribeUrl(webcal) };
}

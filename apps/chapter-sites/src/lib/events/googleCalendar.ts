/**
 * Turning what someone pastes into a Google Calendar id, and turning that id
 * into the handful of URLs the rest of the app needs.
 *
 * A Google Calendar is identified by one email-shaped string — a group
 * calendar's own address, or a plain email for someone's primary calendar.
 * People paste one of three things that encode it: the bare id itself, an
 * embed link's `src=` (url-encoded), or a "share" link's `cid=` (base64).
 * Normalizing all three to the one id they name is what lets the rest of
 * this module build every other URL from a single value, and it's also the
 * security boundary: nothing past `parseGoogleCalendarInput` is
 * attacker-controlled free text, only a string this module has already
 * shaped-checked — which is what makes it safe for `verifyGoogleCalendarReachable`
 * to build a fetch URL from it against a hardcoded host.
 */

/** Loose on purpose: a sanity check against garbage, not an RFC validator. */
const CALENDAR_ID_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isCalendarId(value: string): boolean {
  return CALENDAR_ID_PATTERN.test(value);
}

/**
 * Base64 as Google's "share" link spells it: often missing its padding, and
 * sometimes using the URL-safe alphabet. `atob` wants neither variance fixed
 * up, so both are normalized before decoding.
 */
function decodeShareCid(cid: string): string | null {
  const normalized = cid.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  try {
    return atob(padded);
  } catch {
    return null;
  }
}

/**
 * The ics path Google serves a public calendar's feed at:
 * `/calendar/ical/<id>/public/basic.ics`. Accepted here too, since it's one
 * more thing people paste — most often by copying the "public URL to this
 * calendar" address rather than the embed or share link.
 */
function fromIcsPath(pathname: string): string | null {
  const segment = /^\/calendar\/ical\/([^/]+)\/public\/basic\.ics$/.exec(pathname)?.[1];
  return segment ? decodeURIComponent(segment) : null;
}

export function parseGoogleCalendarInput(raw: string): string | null {
  const trimmed = raw.trim();
  if (trimmed === "") return null;
  if (isCalendarId(trimmed)) return trimmed;

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }

  const src = url.searchParams.get("src");
  if (src && isCalendarId(src)) return src;

  const cid = url.searchParams.get("cid");
  if (cid) {
    const decoded = decodeShareCid(cid);
    if (decoded && isCalendarId(decoded)) return decoded;
  }

  const fromPath = fromIcsPath(url.pathname);
  if (fromPath && isCalendarId(fromPath)) return fromPath;

  return null;
}

export function googleCalendarIcsUrl(id: string): string {
  return `https://calendar.google.com/calendar/ical/${encodeURIComponent(id)}/public/basic.ics`;
}

export function googleCalendarWebcalUrl(id: string): string {
  return `webcal://calendar.google.com/calendar/ical/${encodeURIComponent(id)}/public/basic.ics`;
}

/** Opens Google Calendar's own "add this calendar" flow for the viewer. */
export function googleCalendarAddUrl(id: string): string {
  return `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(id)}`;
}

export function googleCalendarEmbedUrl(id: string, timezone: string): string {
  const params = new URLSearchParams({ src: id, ctz: timezone });
  return `https://calendar.google.com/calendar/embed?${params.toString()}`;
}

/**
 * The same embed as a bare upcoming-events list, for setting inside a page
 * rather than standing as one. Google's frame can't be transparent, so
 * `background` is the colour of whatever it sits on, which is the nearest it
 * gets to belonging there; everything Google would draw around the list is
 * switched off for the same reason.
 */
export function googleCalendarAgendaEmbedUrl(id: string, timezone: string, background: string): string {
  const params = new URLSearchParams({
    src: id,
    ctz: timezone,
    mode: "AGENDA",
    bgcolor: background,
    showTitle: "0",
    showNav: "0",
    showDate: "0",
    showPrint: "0",
    showTabs: "0",
    showCalendars: "0",
    showTz: "0",
  });
  return `https://calendar.google.com/calendar/embed?${params.toString()}`;
}

/**
 * Whether Google will actually serve this calendar's feed with no
 * credentials — i.e. whether it's shared "public" rather than merely
 * existing. The only network call in this module, and deliberately so: it
 * runs once, from the save action, never from a page render.
 */
export async function verifyGoogleCalendarReachable(id: string): Promise<boolean> {
  try {
    const res = await fetch(googleCalendarIcsUrl(id));
    if (!res.ok) return false;
    const body = await res.text();
    return body.startsWith("BEGIN:VCALENDAR");
  } catch {
    return false;
  }
}

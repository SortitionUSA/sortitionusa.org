/** The one host a Luma calendar is framed from, for the page's frame-src. */
export const LUMA_ORIGIN = "https://luma.com";

/** A calendar's id alone, or in an address of Luma's that carries it, wherever that is in the text. */
const ID = "cal-[A-Za-z0-9]+";
const BARE_ID = new RegExp(`^${ID}$`);
const ID_IN_ADDRESS = new RegExp(
  `https://(?:luma\\.com|lu\\.ma)/(?:embed/)?calendar/(${ID})(?![A-Za-z0-9-])`,
);

/** A calendar's public page, luma.com/its-name, however much of the address was copied. */
const PUBLIC_PAGE = /^(?:https?:\/\/)?(?:www\.)?(?:luma\.com|lu\.ma)\/([A-Za-z0-9_-]+)\/?(?:[?#]\S*)?$/;

/**
 * Where a page says which calendar it is, in the tag that opens it in Luma's app. The page names
 * other calendars too, and an event's page has an event here.
 */
const PAGE_CALENDAR = new RegExp(`app-argument=luma://calendar/(${ID})(?![A-Za-z0-9-])`);

/**
 * The Luma calendar id in what someone pasted: the id, a link that has it, or the whole embed code
 * from the calendar's settings on Luma. Null for anything else, including a calendar's public page
 * (luma.com/its-name), which doesn't say its id. Only the id is ever kept, so nothing pasted can
 * choose what the page frames.
 */
export function parseLumaCalendarInput(raw: string): string | null {
  const trimmed = raw.trim();
  if (BARE_ID.test(trimmed)) return trimmed;
  return ID_IN_ADDRESS.exec(trimmed)?.[1] ?? null;
}

/**
 * The Luma calendar id for what someone pasted, asking Luma for it when that is the calendar's
 * public page. Only the page's name is taken from the text, so it can't choose the host fetched.
 * Null when there is no calendar there, or Luma can't be read.
 */
export async function findLumaCalendarId(raw: string): Promise<string | null> {
  const id = parseLumaCalendarInput(raw);
  if (id) return id;
  const name = PUBLIC_PAGE.exec(raw.trim())?.[1];
  if (!name) return null;
  try {
    const res = await fetch(`${LUMA_ORIGIN}/${name}`);
    if (!res.ok) return null;
    return PAGE_CALENDAR.exec(await res.text())?.[1] ?? null;
  } catch {
    return null;
  }
}

/** The calendar's upcoming events, as Luma's own embed, light as the site is whatever the reader's system is. */
export function lumaCalendarEmbedUrl(id: string): string {
  return `${LUMA_ORIGIN}/embed/calendar/${encodeURIComponent(id)}/events?lt=light`;
}

/** The one host a Luma calendar is framed from, for the page's frame-src. */
export const LUMA_ORIGIN = "https://luma.com";

/** A calendar's id alone, or in an address of Luma's that carries it, wherever that is in the text. */
const ID = "cal-[A-Za-z0-9]+";
const BARE_ID = new RegExp(`^${ID}$`);
const ID_IN_ADDRESS = new RegExp(
  `https://(?:luma\\.com|lu\\.ma)/(?:embed/)?calendar/(${ID})(?![A-Za-z0-9-])`,
);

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

/** The calendar's upcoming events, as Luma's own embed, light as the site is whatever the reader's system is. */
export function lumaCalendarEmbedUrl(id: string): string {
  return `${LUMA_ORIGIN}/embed/calendar/${encodeURIComponent(id)}/events?lt=light`;
}

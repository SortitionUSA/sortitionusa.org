/**
 * Sortition USA's own sites, each with its subdomains: sortitionusa.org,
 * sortition.us, which redirects to it, staging's sortitionusa.dev, previews'
 * sortitionusa-previews.dev and local dev's localhost.
 */
const OWN_APEXES = [
  "sortitionusa.org",
  "sortition.us",
  "sortitionusa.dev",
  "sortitionusa-previews.dev",
  "localhost",
] as const;

/**
 * Whether a link leaves Sortition USA's own sites: an http(s) URL to any other
 * apex. A path, an anchor, mailto:, webcal: and the like stay.
 */
export function isExternalHref(href: string): boolean {
  if (!/^https?:\/\//i.test(href)) return false;
  let host: string;
  try {
    host = new URL(href).hostname;
  } catch {
    return false;
  }
  return !OWN_APEXES.some((apex) => host === apex || host.endsWith(`.${apex}`));
}

/**
 * What a link that opens in a new tab carries: a `rel` that severs the opener,
 * always — added to any `rel` the link has of its own, never replaced by it.
 */
export function newTab(rel?: unknown): { target: "_blank"; rel: string } {
  return { target: "_blank", rel: rel ? `${String(rel)} noreferrer` : "noreferrer" };
}

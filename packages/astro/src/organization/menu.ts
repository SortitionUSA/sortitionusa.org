import type { NavItem } from "../components/NavMenu.astro";

/*
 * The main website's menu, from the "SUSA website" proposal: the website's header draws it,
 * and so does the wiki's (apps/wiki, scripts/site-skin.mjs), linking each item back to the
 * website. Items without a page yet go to their menu's page. Paths are the website's own.
 */
const pages: Record<string, string> = {
  Organization: "/about",
  Leadership: "/leadership",
  Chapters: "/chapters",
  Subscribe: "/subscribe",
  Donate: "/donate",
};

const menu = (label: string, href: string, items: string[]): NavItem => ({
  label,
  href,
  items: items.map((item) =>
    pages[item] ? { label: item, href: pages[item] } : { label: item, pending: true },
  ),
});

export const WEBSITE_MENU: NavItem[] = [
  menu("About", "/coming-soon", ["Organization", "Leadership", "Chapters"]),
  menu("Learn", "/coming-soon", ["Overview", "Subscribe", "Wiki"]),
  // The proposal shows Volunteer instead of Join to signed-in members.
  menu("Act", "/act", ["Join", "Invite", "Shop", "Donate"]),
];

import type { NavItem } from "../components/NavMenu.astro";

/*
 * The main website's menu, from the "SUSA website" proposal: the website's header draws it,
 * and so does the wiki's (apps/wiki, scripts/site-skin.mjs), linking each item back to the
 * website. Paths are the website's own; `wiki` is where the wiki's home page is, and `join`
 * the national sign-up on the chapters app's global host — joining Sortition USA, which a
 * chapter can be joined on top of later — each of which the caller knows for its
 * environment. Items without a page yet go to their menu's page.
 */
export function websiteMenu({ wiki, join }: { wiki: string; join: string }): NavItem[] {
  const pages: Record<string, string> = {
    Organization: "/about",
    Leadership: "/leadership",
    Advisors: "/advisors",
    Chapters: "/chapters",
    Subscribe: "/subscribe",
    Wiki: wiki,
    Join: join,
    Donate: "/donate",
  };
  const menu = (label: string, href: string, items: string[]): NavItem => ({
    label,
    href,
    items: items.map((item) =>
      pages[item] ? { label: item, href: pages[item] } : { label: item, pending: true },
    ),
  });
  return [
    menu("About", "/coming-soon", ["Organization", "Leadership", "Advisors", "Chapters"]),
    menu("Learn", "/coming-soon", ["Overview", "Subscribe", "Wiki"]),
    // The proposal shows Volunteer instead of Join to signed-in members.
    menu("Act", "/act", ["Join", "Invite", "Shop", "Donate"]),
  ];
}

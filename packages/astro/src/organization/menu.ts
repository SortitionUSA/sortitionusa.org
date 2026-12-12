import type { NavItem } from "../components/NavMenu.astro";

/*
 * The main website's menu, from the "SUSA website" proposal: the website's header draws it,
 * and so does the wiki's (apps/wiki, scripts/site-skin.mjs), linking each item back to the
 * website. Paths are the website's own; `wiki` is where the wiki's home page is, left out
 * where there is no wiki (the website's production, for now) to drop its item, and `join`
 * the national sign-up on the chapters app's accounts host — joining Sortition USA, which a
 * chapter can be joined on top of later — each of which the caller knows for its
 * environment. Items without a page yet go to their menu's page.
 *
 * Given `login` (the sign-in page on the chapters app's accounts host), the menu also offers a
 * Login link to signed-out visitors and a Members menu to signed-in ones, whose `show` the
 * caller swaps once it knows which a visitor is. The wiki doesn't pass it, so its copy of the menu
 * goes without both.
 */
export function websiteMenu({
  wiki,
  join,
  login,
}: {
  wiki?: string;
  join: string;
  login?: string;
}): NavItem[] {
  const pages: Record<string, string | undefined> = {
    Organization: "/about",
    Leadership: "/leadership",
    Advisors: "/advisors",
    Chapters: "/chapters",
    Sortition: "/sortition",
    Assemblies: "/assemblies",
    Subscribe: "/subscribe",
    Wiki: wiki,
    Join: join,
    Invite: "/invite",
    Donate: "/donate",
    Connect: "/members/connect",
    Calendar: "/members/calendar",
    Resources: "/members/resources",
    Governance: "/members/governance",
    // A placeholder until the volunteer sign-up moves here from Squarespace.
    Volunteer: "/coming-soon",
  };
  const menu = (label: string, href: string, items: string[]): NavItem => ({
    label,
    href,
    items: items.map((item) => {
      const page = pages[item];
      return page ? { label: item, href: page } : { label: item, pending: true };
    }),
  });
  const site = [
    menu("About", "/coming-soon", ["Organization", "Leadership", "Advisors", "Chapters"]),
    menu("Learn", "/coming-soon", ["Sortition", "Assemblies", "Subscribe", ...(wiki ? ["Wiki"] : [])]),
    // The proposal shows Volunteer instead of Join to signed-in members.
    menu("Act", "/act", ["Join", "Invite", "Shop", "Donate"]),
  ];
  if (!login) return site;
  return [
    ...site,
    // Home is still to be designed, so it goes to the menu's page for now.
    {
      ...menu("Members", "/coming-soon", [
        "Home",
        "Connect",
        "Volunteer",
        "Calendar",
        "Resources",
        "Governance",
      ]),
      show: "signed-in",
    },
    { label: "Login", href: login, show: "signed-out" },
  ];
}

import type { NavItem } from "../components/navItem.ts";
import { STORE } from "./store.ts";

/*
 * The main website's menu, from the "SUSA website" proposal: the website's header draws it,
 * and so does the wiki's (apps/wiki, scripts/site-skin.mjs), linking each item back to the
 * website. Paths are the website's own, Join's `/join` among them (the website's
 * nationalSignupUrl, which must agree); `wiki` is where the wiki's home page is, which the caller
 * knows for its environment, left out where there is no wiki (the website's production, for now)
 * to drop its item. Items without a page yet go to their menu's page.
 *
 * Given `login` (the sign-in page on the chapters app's accounts host), the menu also offers a
 * Login link to signed-out visitors and a Members menu to signed-in ones, whose `show` the
 * caller swaps once it knows which a visitor is; `volunteer` is where its Volunteer item goes, the
 * website's /members/volunteer. The wiki doesn't pass them, so its copy of the menu goes
 * without both.
 */
export function websiteMenu({
  wiki,
  login,
  volunteer = "/coming-soon",
}: {
  wiki?: string;
  login?: string;
  volunteer?: string;
}): NavItem[] {
  const pages: Record<string, string | undefined> = {
    Organization: "/about",
    Leadership: "/leadership",
    Advisors: "/advisors",
    Ecosystem: "/ecosystem",
    Chapters: "/chapters",
    Sortition: "/sortition",
    Assemblies: "/assemblies",
    Subscribe: "/subscribe",
    Library: "/library",
    Wiki: wiki,
    Join: "/join",
    Invite: "/invite",
    Donate: "/donate",
    Shop: STORE,
    Home: "/members",
    Resources: "/members/resources",
    Governance: "/members/governance",
    Volunteer: volunteer,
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
    menu("About", "/coming-soon", ["Organization", "Leadership", "Advisors", "Ecosystem", "Chapters"]),
    menu("Learn", "/coming-soon", [
      "Sortition",
      "Assemblies",
      "Subscribe",
      "Library",
      ...(wiki ? ["Wiki"] : []),
    ]),
    // The proposal shows Volunteer instead of Join to signed-in members.
    menu("Act", "/coming-soon", ["Join", "Invite", "Shop", "Donate"]),
  ];
  if (!login) return site;
  return [
    ...site,
    {
      ...menu("Members", "/members", ["Home", "Volunteer", "Resources", "Governance"]),
      show: "signed-in",
    },
    { label: "Login", href: login, show: "signed-out" },
  ];
}

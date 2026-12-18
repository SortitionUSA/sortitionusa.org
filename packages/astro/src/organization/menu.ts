import type { NavItem } from "../components/navItem.ts";
import { INTRO_MEETING } from "./meeting.ts";
import socialLinks from "./social.json" with { type: "json" };
import { STORE } from "./store.ts";

const SUBSTACK = socialLinks.find((link) => link.label === "Substack")!.href;

/*
 * The main website's menu, from the "SUSA website" proposal: the website's header draws it,
 * and so does the wiki's (apps/wiki, scripts/site-skin.mjs), linking each item back to the
 * website. Paths are the website's own, Join's `/join` among them (the website's
 * nationalSignupUrl, which must agree); `wiki` is where the wiki's home page is, which the caller
 * knows for its environment, left out where there is no wiki (the website's production, for now)
 * to drop its item.
 *
 * Given `login` (the sign-in page on the chapters app's accounts host), the menu also offers a
 * Login link to signed-out visitors and a Members menu to signed-in ones, whose `show` the
 * caller swaps once it knows which a visitor is. The wiki doesn't pass it, so its copy of the menu
 * goes without both.
 */
export function websiteMenu({ wiki, login }: { wiki?: string; login?: string }): NavItem[] {
  const pages = {
    Organization: "/about",
    Leadership: "/leadership",
    Ecosystem: "/ecosystem",
    Chapters: "/chapters",
    Sortition: "/sortition",
    Assemblies: "/assemblies",
    FAQ: "/faq",
    Subscribe: "/subscribe",
    Substack: SUBSTACK,
    Library: "/library",
    Join: "/join",
    Invite: "/invite",
    Donate: "/donate",
    Shop: STORE,
    Home: "/members",
    Resources: "/members/resources",
    Governance: "/members/governance",
    Volunteer: "/members/volunteer",
    "Book an intro meeting": INTRO_MEETING,
  };
  const links = (...labels: (keyof typeof pages)[]): NavItem[] =>
    labels.map((label) => ({ label, href: pages[label] }));
  const site: NavItem[] = [
    { label: "About", items: links("Organization", "Leadership", "Ecosystem", "Chapters") },
    {
      label: "Learn",
      items: [
        ...links("Sortition", "Assemblies", "FAQ", "Subscribe", "Substack", "Library"),
        ...(wiki ? [{ label: "Wiki", href: wiki }] : []),
      ],
    },
    // The proposal shows Volunteer instead of Join to signed-in members.
    { label: "Act", items: links("Join", "Invite", "Shop", "Donate") },
  ];
  if (!login) return site;
  return [
    ...site,
    {
      label: "Members",
      items: links("Home", "Volunteer", "Resources", "Governance", "Book an intro meeting"),
      show: "signed-in",
    },
    { label: "Login", href: login, show: "signed-out" },
  ];
}

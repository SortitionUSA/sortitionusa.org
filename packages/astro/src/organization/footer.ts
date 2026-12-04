import socialLinks from "./social.json" with { type: "json" };
import { SQUARESPACE } from "./squarespace.ts";

/*
 * What every footer says about the organization: layouts/website/OrganizationFooter.astro
 * draws it on the sites, and the wiki (apps/wiki, scripts/site-skin.mjs) draws it too.
 * `website` is the main website's origin, or "" on the website itself, where its own pages
 * are relative. Node runs this outside Vite for the wiki, so its imports carry their
 * extensions and nothing more.
 */
export function organizationFooter(website: string) {
  return {
    // What Sortition USA is, around its former name, which is set in italics.
    about: {
      before: "Sortition USA (formerly ",
      formerly: "Democracy Without Elections",
      after: ") is a 501(c)(3) public charity.",
    },
    donate: { label: "Donate", href: `${website}/donate` },
    legal: [
      { label: "Code of Conduct", href: `${website}/code-of-conduct` },
      { label: "Privacy Policy", href: `${website}/privacy-policy` },
      { label: "Contact", href: `${SQUARESPACE}/contact` },
    ],
    // Icons are Simple Icons (simpleicons.org, CC0) paths on a 24-unit grid. An account with
    // no href yet is left out.
    socialLabel: "Sortition USA elsewhere",
    social: socialLinks.flatMap(({ label, href, icon }) => (href ? [{ label, href, icon }] : [])),
  };
}

import type { Social } from "./socials.ts";

/*
 * What every footer says about the organization: layouts/website/OrganizationFooter.astro
 * draws it on the sites, and the wiki (apps/wiki, scripts/site-skin.mjs) draws it too.
 * `website` is the main website's origin, or "" on the website itself, where its own pages
 * are relative. `socials` are the organization's channels, which each site reads from the
 * database when it is deployed (readSocials). Node runs this outside Vite for the wiki, so its imports carry their
 * extensions and nothing more.
 */
export function organizationFooter(website: string, socials: readonly Social[]) {
  return {
    // What Sortition USA is, its name marked with an asterisk, and the asterisk's note in small
    // type below, which gives its former name in italics.
    about: {
      before: "Sortition USA*",
      after: " is a 501(c)(3) public charity.",
      note: "*formerly ",
      formerly: "Democracy Without Elections",
    },
    donate: { label: "Donate", href: `${website}/donate` },
    legal: [
      { label: "Code of Conduct", href: `${website}/code-of-conduct` },
      { label: "Privacy Policy", href: `${website}/privacy-policy` },
      { label: "Contact", href: `${website}/contact` },
    ],
    socialLabel: "Sortition USA elsewhere",
    social: socials.map(({ label, href, icon }) => ({ label, href, icon })),
  };
}

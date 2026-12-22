import socialLinks from "./social.json" with { type: "json" };

/*
 * What every footer says about the organization: layouts/website/OrganizationFooter.astro
 * draws it on the sites, and the wiki (apps/wiki, scripts/site-skin.mjs) draws it too.
 * `website` is the main website's origin, or "" on the website itself, where its own pages
 * are relative. Node runs this outside Vite for the wiki, so its imports carry their
 * extensions and nothing more.
 */
export function organizationFooter(website: string) {
  return {
    // What Sortition USA is, its name marked with an asterisk, and the asterisk's note in small
    // type below, which gives its former name in italics.
    about: {
      before: "Sortition USA*",
      after: " is a 501(c)(3) public charity.",
      note: "*formerly ",
      formerly: "Democracy Without Elections",
    },
    // The website's own footer alone; the wiki and the Squarespace pages go without.
    subscribe: { label: "Subscribe", href: `${website}/subscribe` },
    donate: { label: "Donate", href: `${website}/donate` },
    legal: [
      { label: "Code of Conduct", href: `${website}/code-of-conduct` },
      { label: "Privacy Policy", href: `${website}/privacy-policy` },
      { label: "Contact", href: `${website}/contact` },
    ],
    // Icons are Simple Icons (simpleicons.org, CC0) paths on a 24-unit grid. An account with
    // no href yet is left out.
    socialLabel: "Sortition USA elsewhere",
    social: socialLinks.flatMap(({ label, href, icon }) => (href ? [{ label, href, icon }] : [])),
  };
}

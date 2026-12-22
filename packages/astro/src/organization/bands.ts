import type { NavItem } from "../components/navItem.ts";
import { dotRef } from "../components/portrait.ts";
import { escapeHtml } from "../html.ts";
import { WAVE_HEIGHT, WAVE_PATHS } from "../layouts/website/waves.ts";
import { isExternalHref, newTab } from "../links.ts";
import { refValue, themeValue } from "../skins/files.ts";
import type { Skin } from "../skins/files.ts";
import { organizationFooter } from "./footer.ts";

/*
 * The website's header and footer bands as HTML and CSS strings, for pages the
 * sites don't draw: the wiki (apps/wiki, scripts/site-skin.mjs) and the
 * Squarespace pages that load the website's /embed/squarespace files. They copy
 * layouts/website/Header.astro, Footer.astro, OrganizationFooter.astro and
 * Page.astro's waves, components/NavMenu.astro and Portrait.astro, and
 * styles/base.css's .button and .actions, which neither page can render, so a change to how
 * those look is made here too.
 * The CSS holds literals (skins/files.ts's literalTheme), as nothing on those
 * pages defines the skin's custom properties, and every class starts `susa-`, so
 * it touches nothing of the page's own. Node runs this outside Vite for the
 * wiki, so its imports carry their extensions.
 */

/** Stands in for the website's origin in a link, for the page to put in place. */
export const WEBSITE = "{website}";

export interface BandsOptions {
  skin: Skin;
  /** literalTheme() for the skin. */
  theme: Record<string, string>;
  /** Where the dark horizontal logo is: a URL, or the SVG as a data: URL. */
  logoSrc: string;
  menu: NavItem[];
  /**
   * Where a link goes, from the href the menu or the footer gives it. By default a path is on
   * the website, at WEBSITE, and anything else stays as it is.
   */
  address?: (href: string) => string;
  /** The page's own name beside the logo, as Header.astro's `title`. */
  title?: { label: string; href: string };
  /** Links after the menu, at the band's far end, as in Header.astro's slot. Taken as they are. */
  links?: { label: string; href: string }[];
  /**
   * Whether the bands meet the page on Page.astro's waves, as on the website. Without them
   * they're flat and bordered, for the wiki, which keeps its own spacing.
   */
  waves?: boolean;
}

export interface Bands {
  header: string;
  footer: string;
  css: string;
}

/**
 * An element's HTML; a string child is text, escaped here. A link that leaves our sites opens in
 * a new tab, as Link.astro's does.
 */
const VOID = new Set(["br", "img"]);
interface Html {
  html: string;
}
const h = (
  tag: string,
  attributes: Record<string, string | undefined> = {},
  ...children: (string | Html)[]
) => {
  const external = tag === "a" && attributes.href !== undefined && isExternalHref(attributes.href);
  const attrs = Object.entries(external ? { ...attributes, ...newTab(attributes.rel) } : attributes)
    .filter(([, value]) => value !== undefined)
    .map(([name, value]) => ` ${name}="${escapeHtml(String(value))}"`)
    .join("");
  if (VOID.has(tag)) return { html: `<${tag}${attrs}>` };
  const inner = children
    .map((child) => (typeof child === "string" ? escapeHtml(child) : child.html))
    .join("");
  return { html: `<${tag}${attrs}>${inner}</${tag}>` };
};

type Resolved = Omit<NavItem, "href" | "items"> & { href: string; items?: Resolved[] };

/** An item with no href of its own goes to its menu's, as NavMenu.astro does. */
const resolve = (items: NavItem[], parent?: string): Resolved[] =>
  items.map(({ label, href, items: inner }) => ({
    label,
    href: href ?? parent ?? "#",
    items: inner && resolve(inner, href),
  }));

/**
 * base.css's .button's colors and corners, for a primary button: the footer's Subscribe here, and
 * a page's own, such as Squarespace's Add to cart. Sizes stay the selector's own.
 */
export function primaryButtonCss(selectors: string[], theme: Record<string, string>): string {
  const value = themeValue(theme);
  return `${selectors.join(",\n")} {
  border: 2px solid ${value("--color-accent")};
  border-radius: ${value("--button-radius")};
  background: ${value("--color-accent")};
  color: ${value("--color-accent-contrast")};
  font-weight: 700;
  text-decoration: none;
  transition:
    background ${value("--transition")},
    border-color ${value("--transition")};
}
${selectors.map((selector) => `${selector}:hover`).join(",\n")} {
  border-color: ${value("--color-accent-hover")};
  background: ${value("--color-accent-hover")};
  color: ${value("--color-accent-contrast")};
  text-decoration: none;
}
`;
}

/** A path on the website gets WEBSITE for its origin; anything else stays as it is. */
export const websiteAddress = (href: string): string => (href.startsWith("/") ? `${WEBSITE}${href}` : href);

export function websiteBands({
  skin,
  theme,
  logoSrc,
  menu,
  address = websiteAddress,
  title,
  links = [],
  waves = false,
}: BandsOptions): Bands {
  const value = themeValue(theme);
  const wavy = waves ? " susa-waves" : "";

  // Header.astro and NavMenu.astro: a menu with items is a <details>, so it
  // opens without a script.
  const navItem = (item: Resolved): Html => {
    if (!item.items) return h("li", {}, h("a", { href: address(item.href) }, item.label));
    const inner = item.items.map((link) =>
      h("li", {}, h("a", { href: address(link.href) }, h("span", {}, link.label))),
    );
    return h(
      "li",
      {},
      h(
        "details",
        { name: "susa-main" },
        h("summary", {}, item.label),
        h("ul", { class: "susa-dropdown" }, ...inner),
      ),
    );
  };

  // The waves' clip paths, which a clip-path can only reach in the page itself.
  const clipPaths = h(
    "svg",
    { class: "susa-clip-paths", "aria-hidden": "true", focusable: "false" },
    h(
      "clipPath",
      { id: "susa-wave-above", clipPathUnits: "objectBoundingBox" },
      h("path", { d: WAVE_PATHS.above }),
    ),
    h(
      "clipPath",
      { id: "susa-wave-below", clipPathUnits: "objectBoundingBox" },
      h("path", { d: WAVE_PATHS.below }),
    ),
  );

  const header = h(
    "header",
    { class: `susa-header${wavy}` },
    ...(waves ? [clipPaths] : []),
    h(
      "div",
      { class: "susa-brand" },
      h(
        "a",
        { class: "susa-logo", href: address("/") },
        h("img", { src: logoSrc, alt: "Sortition USA home" }),
      ),
      ...(title ? [h("a", { class: "susa-title", href: title.href }, title.label)] : []),
    ),
    h(
      "div",
      { class: "susa-header-content" },
      h("nav", { class: "susa-nav", "aria-label": "Main" }, h("ul", {}, ...resolve(menu).map(navItem))),
      ...links.map((link) => h("a", { href: link.href }, link.label)),
    ),
  );

  // Footer.astro, OrganizationFooter.astro and, for each account elsewhere,
  // Portrait.astro, its dot's color taken from the skin.
  const { about, subscribe, donate, legal, socialLabel, social } = organizationFooter("");
  const footer = h(
    "footer",
    { class: `susa-footer${wavy}` },
    h(
      "p",
      {},
      about.before,
      about.after,
      h("br"),
      h("small", { class: "susa-formerly" }, about.note, h("em", {}, about.formerly)),
    ),
    h(
      "div",
      { class: "susa-actions" },
      h("a", { class: "susa-button", href: address(subscribe.href) }, subscribe.label),
      h("a", { class: "susa-button susa-secondary", href: address(donate.href) }, donate.label),
    ),
    h(
      "p",
      {},
      ...legal.flatMap((link, i) => [
        ...(i > 0 ? [" · "] : []),
        h("a", { href: address(link.href) }, link.label),
      ]),
    ),
    h(
      "ul",
      { class: "susa-social", "aria-label": socialLabel },
      ...social.map((link, index) =>
        h(
          "li",
          {},
          h(
            "a",
            // `title` rather than `data-tooltip`: the wiki and Squarespace pages this footer is
            // drawn for don't run the script that shows a `data-tooltip`.
            { href: address(link.href), "aria-label": link.label, title: link.label },
            h(
              "span",
              {
                class: "susa-dot",
                style: `background: ${refValue(skin, dotRef(index))}`,
                "aria-hidden": "true",
              },
              h("svg", { viewBox: "0 0 24 24" }, h("path", { d: link.icon })),
            ),
          ),
        ),
      ),
    ),
  );

  // :visited alongside each link's color, or a page's own a:visited outranks
  // them and draws a visited link in a color the band's charcoal can't carry.
  const css = `.susa-header,
.susa-footer {
  padding-inline: max(${value("--space-3")}, calc((100% - ${value("--width-page")}) / 2 + ${value("--space-3")}));
  background: ${value("--color-chrome")};
  color: ${value("--color-chrome-text")};
  font: ${value("--font-size-base")} / ${value("--line-height-body")} ${value("--font-body")};
  -webkit-font-smoothing: antialiased;
}

.susa-header *,
.susa-header *::before,
.susa-header *::after,
.susa-footer *,
.susa-footer *::before,
.susa-footer *::after {
  box-sizing: border-box;
}

.susa-header {
  position: relative;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: ${value("--space-3")} ${value("--space-5")};
  padding-block: ${value("--space-3")};
  border-bottom: 1px solid ${value("--color-chrome-border")};
}

.susa-brand,
.susa-header-content {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: ${value("--space-2")} ${value("--space-4")};
}

/* Kept to the far end when it wraps, as Header.astro's is. */
.susa-header-content {
  justify-content: flex-end;
  margin-inline-start: auto;
}

/* The dark logo has an 8-unit margin of its own on a 64-unit-high logo, so
   3.75rem draws the logo itself at 3rem. */
.susa-logo img {
  display: block;
  width: auto;
  max-width: 100%;
  height: 3.75rem;
}

.susa-header ul {
  display: flex;
  flex-direction: column;
  gap: ${value("--space-2")};
  margin: 0;
  padding: 0;
  list-style: none;
}

.susa-header li {
  position: relative;
  margin: 0;
}

.susa-nav > ul {
  flex-direction: row;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: ${value("--space-2")} ${value("--space-4")};
}

.susa-header a {
  text-decoration: none;
}
.susa-header a:hover {
  text-decoration: underline;
}

.susa-header summary {
  list-style: none;
  cursor: pointer;
}
.susa-header summary::-webkit-details-marker {
  display: none;
}

.susa-title,
.susa-title:visited,
.susa-logo:visited,
.susa-nav > ul > li > a,
.susa-nav > ul > li > a:visited,
.susa-header-content > a,
.susa-header-content > a:visited,
.susa-nav summary {
  color: ${value("--color-chrome-text")};
}
/* A menu is bold and a link isn't, which tells what opens from what goes somewhere. */
.susa-title,
.susa-nav summary {
  font-weight: 700;
}
.susa-title:hover,
.susa-nav > ul > li > a:hover,
.susa-header-content > a:hover,
.susa-nav summary:hover {
  color: ${value("--color-accent-light")};
}

.susa-title {
  font-family: ${value("--font-head")};
  font-size: ${value("--font-size-lg")};
  letter-spacing: ${value("--letter-spacing-heading")};
}

.susa-header .susa-dropdown {
  position: absolute;
  z-index: 1;
  top: 100%;
  left: 0;
  min-width: 10rem;
  margin-top: ${value("--space-2")};
  padding: ${value("--space-2")} 0;
  gap: 0;
  border: 1px solid ${value("--color-border")};
  background: ${value("--color-surface")};
}

.susa-dropdown a,
.susa-dropdown a:visited {
  display: block;
  padding: ${value("--space-1")} ${value("--space-3")};
  color: ${value("--color-heading")};
}
.susa-dropdown a:hover {
  color: ${value("--color-accent")};
}

.susa-nav > ul > li:last-child .susa-dropdown,
.susa-header .susa-dropdown.susa-flipped {
  right: 0;
  left: auto;
}

.susa-footer {
  display: grid;
  gap: ${value("--space-3")};
  justify-items: center;
  padding-block: ${value("--space-5")};
  border-top: 1px solid ${value("--color-chrome-border")};
  text-align: center;
}

.susa-footer p {
  margin: 0;
}

.susa-footer .susa-formerly {
  font-size: ${value("--font-size-sm")};
}

/* Underlined, as a browser draws a link on the website. */
.susa-footer a,
.susa-footer a:visited {
  color: ${value("--color-chrome-text")};
  text-decoration: underline;
}
.susa-footer a:hover {
  color: ${value("--color-accent-light")};
}

.susa-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: ${value("--space-3")};
}

.susa-footer .susa-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: ${value("--control-button-height")};
  padding: ${value("--space-1")} ${value("--space-4")};
  font: 700 ${value("--font-size-sm")} / 1.2 ${value("--font-body")};
}
${primaryButtonCss([".susa-footer .susa-button", ".susa-footer .susa-button:visited"], theme)}
.susa-footer .susa-button.susa-secondary {
  background: ${value("--color-surface")};
  color: ${value("--color-accent")};
}
.susa-footer .susa-button.susa-secondary:hover {
  border-color: ${value("--color-accent")};
  background: ${value("--color-accent-soft")};
  color: ${value("--color-accent")};
}

.susa-social {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: ${value("--space-2")} ${value("--space-3")};
  margin: 0;
  padding: 0;
  list-style: none;
}

.susa-social li {
  margin: 0;
}

.susa-social a {
  display: block;
  border-radius: 50%;
}

/* Portrait.astro's small dot. Hover rings it in the band's text color rather
   than recoloring it, so each account keeps its color. */
.susa-dot {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 3rem;
  height: 3rem;
  padding: calc(3rem * 0.0875);
  border-radius: 50%;
  color: ${refValue(skin, "white")};
  vertical-align: middle;
}
.susa-dot svg {
  width: 58%;
  height: 58%;
  fill: currentColor;
}
.susa-social a:hover .susa-dot,
.susa-social a:focus-visible .susa-dot {
  box-shadow: 0 0 0 2px ${value("--color-chrome-text")};
}
`;

  // As Header.astro and Page.astro draw them: the header carries on under a wave hanging over
  // the page, and the footer rises over its foot on another.
  const wavesCss = `
.susa-clip-paths {
  position: absolute;
  width: 0;
  height: 0;
}

.susa-waves {
  --susa-wave-height: ${WAVE_HEIGHT};
}

.susa-header.susa-waves {
  z-index: 2;
  margin-bottom: var(--susa-wave-height);
  padding-block: ${value("--space-2")} 0;
  border-bottom: 0;
}

/* The dark logo has an 8-unit margin of its own on a 64-unit-high logo, so
   4.5rem draws the logo itself at 3.6rem. */
.susa-waves .susa-logo img {
  height: 4.5rem;
}

.susa-footer.susa-waves {
  position: relative;
  margin-top: var(--susa-wave-height);
  padding-top: ${value("--space-3")};
  border-top: 0;
}

.susa-header.susa-waves::after,
.susa-footer.susa-waves::before {
  content: "";
  position: absolute;
  inset-inline: 0;
  height: calc(var(--susa-wave-height) + 1px);
  background: ${value("--color-chrome")};
  pointer-events: none;
}
.susa-header.susa-waves::after {
  top: calc(100% - 1px);
  clip-path: url(#susa-wave-above);
}
.susa-footer.susa-waves::before {
  bottom: calc(100% - 1px);
  clip-path: url(#susa-wave-below);
}
`;

  return { header: header.html, footer: footer.html, css: waves ? css + wavesCss : css };
}

/**
 * The header's HTML as a JavaScript string literal for a script that places it:
 * "<" escaped, so that nothing in it can close the <script> it may be inlined in.
 */
export const scriptString = (html: string) => JSON.stringify(html).replaceAll("<", "\\u003C");

/**
 * Script that closes the header's open menu on a click elsewhere or Escape, and
 * turns one that would run past the window's right edge leftward, as
 * Dropdown.astro's does; a menu opens without one. It reads the header from a `header` variable in
 * scope. ES2017 at most, for the browsers MediaWiki supports.
 */
export const MENU_SCRIPT = `function open() {
    return header.querySelector("details[open]");
  }
  document.addEventListener("click", function (event) {
    var details = open();
    if (details && (!details.contains(event.target) || event.target.closest("a"))) details.open = false;
  });
  document.addEventListener("keydown", function (event) {
    var details = open();
    if (event.key !== "Escape" || !details) return;
    details.open = false;
    details.querySelector("summary").focus();
  });
  header.addEventListener("toggle", function (event) {
    var panel = event.target.open && event.target.querySelector(".susa-dropdown");
    if (!panel) return;
    panel.classList.remove("susa-flipped");
    if (panel.getBoundingClientRect().right > document.documentElement.clientWidth) {
      panel.classList.add("susa-flipped");
    }
  }, true);`;

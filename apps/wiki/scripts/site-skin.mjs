#!/usr/bin/env node
// Writes the stylesheet, HTML and script that give the wiki the main
// website's header band and menu above every page, its footer band below, and
// restyle Vector 2022 in the default skin, into the directory it's given. The
// Dockerfile runs it, and container/LocalSettings.php puts what it writes in
// every page (README.md, "The site's look"). All of it is built from what the sites build from — the skin's data in packages/skins,
// and the menu, footer and skin rendering in packages/astro — so a restyle or
// a change to the menu or footer reaches the wiki with its next image.
//
//   node apps/wiki/scripts/site-skin.mjs <directory>
//
// A script outside Vite can't import packages/astro's skins/index.ts, which
// globs the skins with import.meta.glob, so this reads their JSON itself and
// imports only the modules that have no imports of their own.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DEFAULT_SKIN } from "../../../packages/astro/src/skins/default.ts";
import {
  fontsUrl,
  literalTheme,
  logoSvg,
  refValue,
  tokensFrom,
} from "../../../packages/astro/src/skins/files.ts";
import { dotColor } from "../../../packages/astro/src/components/portrait.ts";
import { organizationFooter } from "../../../packages/astro/src/organization/footer.ts";
import { websiteMenu } from "../../../packages/astro/src/organization/menu.ts";

const out = process.argv[2];
if (!out) {
  console.error("Usage: node apps/wiki/scripts/site-skin.mjs <directory>");
  process.exit(1);
}

const here = dirname(fileURLToPath(import.meta.url));
const skins = join(here, "../../../packages/skins");
const readJson = (path) => JSON.parse(readFileSync(join(skins, path), "utf8"));

const skin = readJson(`${DEFAULT_SKIN}/skin.json`);
const theme = literalTheme(skin, tokensFrom(readJson("tokens.json")));
const value = (name) => {
  if (!(name in theme)) throw new Error(`The ${DEFAULT_SKIN} skin defines no ${name}`);
  return theme[name];
};

const logo = logoSvg(
  "logo-horizontal-dark.svg",
  skin,
  readJson(`${DEFAULT_SKIN}/logo.json`),
  readJson("mark.json"),
);

// An item with no href of its own goes to its menu's, as NavMenu.astro does.
const resolve = (items, parent) =>
  items.map(({ label, href, pending, items: inner }) => ({
    label,
    href: href ?? parent ?? "#",
    pending,
    items: inner && resolve(inner, href),
  }));

// Stands in for the wiki's own origin in the menu's link to it: the page drops
// it, leaving a path on the wiki.
const WIKI = "{wiki}";
// Stands in for chapters' global host in the menu's Join, which the page
// replaces with its environment's.
const CHAPTERS = "{chapters}";

// Where a link goes: a path on the website gets the environment's website
// origin, which container/LocalSettings.php puts in place of {website}; the
// menu's Join goes to chapters' global host, in place of {chapters}; the
// menu's link to the wiki becomes a path on the wiki; and a whole address
// elsewhere stays as it is.
const address = (href) => {
  if (href.startsWith(WIKI)) return href.slice(WIKI.length);
  if (href.startsWith(CHAPTERS)) return href;
  return href.startsWith("/") ? `{website}${href}` : href;
};

const escape = (text) =>
  String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// An element's HTML; a string child is text, escaped here.
const VOID = new Set(["br", "img", "path"]);
const h = (tag, attributes = {}, ...children) => {
  const attrs = Object.entries(attributes)
    .filter(([, value]) => value !== undefined)
    .map(([name, value]) => ` ${name}="${escape(value)}"`)
    .join("");
  if (VOID.has(tag)) return { html: `<${tag}${attrs}${tag === "path" ? " /" : ""}>` };
  const inner = children.map((child) => (typeof child === "string" ? escape(child) : child.html)).join("");
  return { html: `<${tag}${attrs}>${inner}</${tag}>` };
};

// The website's Header.astro and NavMenu.astro: a menu with items is a
// <details>, so it opens without a script.
const navItem = (item) => {
  if (!item.items) return h("li", {}, h("a", { href: address(item.href) }, item.label));
  const links = item.items.map((inner) =>
    h(
      "li",
      {},
      h(
        "a",
        { href: address(inner.href), class: inner.pending ? "susa-pending" : undefined },
        h("span", {}, inner.label),
      ),
    ),
  );
  return h(
    "li",
    {},
    h(
      "details",
      { name: "susa-main" },
      h("summary", {}, item.label),
      h("ul", { class: "susa-dropdown" }, ...links),
    ),
  );
};

const header = h(
  "header",
  { class: "susa-header" },
  h(
    "div",
    { class: "susa-brand" },
    h(
      "a",
      { class: "susa-logo", href: "{website}/" },
      h("img", { src: `data:image/svg+xml,${encodeURIComponent(logo)}`, alt: "Sortition USA home" }),
    ),
    h("a", { class: "susa-title", href: "/" }, "Wiki"),
  ),
  h(
    "div",
    { class: "susa-header-content" },
    h(
      "nav",
      { class: "susa-nav", "aria-label": "Main" },
      h("ul", {}, ...resolve(websiteMenu({ wiki: `${WIKI}/`, join: `${CHAPTERS}/signup` })).map(navItem)),
    ),
  ),
);

// The color of the index-th of a series of dots, as the website's Portrait.astro
// draws it: dotColor() names the skin's variable, which the wiki has no copy
// of, so this takes its value from the skin.
const dot = (index) => {
  const [, group, shade] = dotColor(index).match(/--color-(\d)(-dark)?\)/);
  return refValue(skin, [Number(group), shade ? "dark" : "base"]);
};

// The website's Footer.astro, OrganizationFooter.astro and, for each account
// elsewhere, Portrait.astro.
const { about, donate, legal, socialLabel, social } = organizationFooter("");
const footer = h(
  "footer",
  { class: "susa-footer" },
  h(
    "p",
    {},
    about.before,
    about.after,
    h("br"),
    h("small", { class: "susa-formerly" }, about.note, h("em", {}, about.formerly)),
  ),
  h("p", {}, h("a", { class: "susa-button", href: address(donate.href) }, donate.label)),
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
          { href: address(link.href), "aria-label": link.label, title: link.label },
          h(
            "span",
            { class: "susa-dot", style: `background: ${dot(index)}`, "aria-hidden": "true" },
            h("svg", { viewBox: "0 0 24 24" }, h("path", { d: link.icon })),
          ),
        ),
      ),
    ),
  ),
);

// Vector 2022 reads Codex's custom properties, so setting them to the skin's
// roles restyles it throughout.
const progressive = (suffix, role) =>
  ["color", "background-color", "border-color"].map((kind) => [`--${kind}-progressive${suffix}`, role]);
const codex = [
  ["--background-color-base", "--color-surface"],
  ["--background-color-neutral-subtle", "--color-background"],
  ["--color-base", "--color-text"],
  ["--color-emphasized", "--color-heading"],
  ["--color-subtle", "--color-text-muted"],
  ["--color-visited", "--color-accent"],
  ["--background-color-progressive-subtle", "--color-accent-soft"],
  ["--border-color-subtle", "--color-border"],
  ...progressive("", "--color-accent"),
  ...progressive("--hover", "--color-accent-hover"),
  ...progressive("--active", "--color-accent-hover"),
];

const generated = `Generated by apps/wiki/scripts/site-skin.mjs from the ${DEFAULT_SKIN} skin.`;

// The bands are packages/astro's website Header.astro, NavMenu.astro,
// Footer.astro and OrganizationFooter.astro, and the footer's button is
// base.css's .button, drawn the same way: keep them in step. Vector's own
// header stays beneath the header band, for search and signing in, without its
// logo, which the band now carries; its own footer, with the wiki's licence
// and policies, stays above the footer band.
const css = `/* ${generated} */

:root {
${codex.map(([name, role]) => `  ${name}: ${value(role)};`).join("\n")}
}

html,
body {
  font-family: ${value("--font-body")};
}

.mw-body h1,
.mw-body .mw-heading1,
.mw-body-content h1,
.mw-body-content .mw-heading1,
.mw-body-content h2,
.mw-body-content .mw-heading2,
.mw-body-content h3,
.mw-body-content .mw-heading3 {
  color: ${value("--color-heading")};
  font-family: ${value("--font-head")};
  font-weight: ${value("--heading-weight")};
  letter-spacing: ${value("--letter-spacing-heading")};
}

.vector-header-start .mw-logo {
  display: none;
}

.susa-header,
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

/* Over Vector's header (z-index 3), which the band's dropdowns open across. */
.susa-header {
  position: relative;
  z-index: 4;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: ${value("--space-3")} ${value("--space-5")};
  margin-bottom: ${value("--space-4")};
  padding-block: ${value("--space-3")};
  border-bottom: 1px solid ${value("--color-chrome-border")};
  animation: susa-unfold ${value("--transition-unfold")};
}

/* The band draws itself in from its top edge down when the page appears. Its
   height is there from the start, so nothing below it moves. */
@keyframes susa-unfold {
  from {
    clip-path: inset(0 0 100% 0);
  }
  to {
    clip-path: inset(0);
  }
}
@media (prefers-reduced-motion: reduce) {
  .susa-header {
    animation: none;
  }
}

.susa-brand,
.susa-header-content {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: ${value("--space-2")} ${value("--space-4")};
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
  gap: ${value("--space-2")} ${value("--space-4")};
}

.susa-header a {
  text-decoration: none;
}
.susa-header a:hover {
  text-decoration: underline;
}

.susa-header summary {
  cursor: pointer;
}

/* :visited too, or Vector's a:visited outranks them and draws a visited link
   in the accent, which the band's charcoal can't carry. */
.susa-title,
.susa-title:visited,
.susa-logo:visited,
.susa-nav > ul > li > a,
.susa-nav > ul > li > a:visited,
.susa-nav summary {
  color: ${value("--color-chrome-text")};
  font-weight: 700;
}
.susa-title:hover,
.susa-nav > ul > li > a:hover,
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

.susa-nav > ul > li:last-child .susa-dropdown {
  right: 0;
  left: auto;
}

.susa-dropdown .susa-pending span {
  color: ${value("--color-text-muted")};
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

/* Underlined, as a browser draws a link on the website, which Vector doesn't. */
.susa-footer a,
.susa-footer a:visited {
  color: ${value("--color-chrome-text")};
  text-decoration: underline;
}
.susa-footer a:hover {
  color: ${value("--color-accent-light")};
}

.susa-footer .susa-button,
.susa-footer .susa-button:visited {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: ${value("--control-button-height")};
  padding: ${value("--space-1")} ${value("--space-4")};
  border: 2px solid ${value("--color-accent")};
  border-radius: ${value("--button-radius")};
  background: ${value("--color-accent")};
  color: ${value("--color-accent-contrast")};
  font: 700 ${value("--font-size-sm")} / 1.2 ${value("--font-body")};
  text-decoration: none;
  transition:
    background ${value("--transition")},
    border-color ${value("--transition")};
}
.susa-footer .susa-button:hover {
  color: ${value("--color-accent-contrast")};
  border-color: ${value("--color-accent-hover")};
  background: ${value("--color-accent-hover")};
  text-decoration: none;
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

// Inlined in each page's <head> (container/LocalSettings.php), which puts the
// header's HTML in place of "{header}", so the header is placed as the parser
// reaches Vector's own, before the page is first drawn, rather than once
// ResourceLoader has loaded a module. ES2017 at most, for the browsers
// MediaWiki supports.
const js = `/* ${generated} */
(function () {
  var template = document.createElement("template");
  template.innerHTML = "{header}";
  var header = template.content.firstElementChild;

  // Above Vector's own header, and after its "Jump to content" link, which
  // stays the first thing a keyboard reaches.
  function place() {
    var vector = document.querySelector(".vector-header-container, .mw-page-container");
    if (vector) vector.parentNode.insertBefore(header, vector);
    return Boolean(vector);
  }
  if (!place()) {
    var observer = new MutationObserver(function () {
      if (place()) observer.disconnect();
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
    document.addEventListener("DOMContentLoaded", function () {
      observer.disconnect();
      if (!header.isConnected) document.body.prepend(header);
    });
  }

  // A menu opens without a script; this only closes it on a click elsewhere
  // or Escape.
  function open() {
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
})();
`;

mkdirSync(out, { recursive: true });
writeFileSync(join(out, "site.css"), css);
writeFileSync(join(out, "header.js"), js);
writeFileSync(join(out, "header.html"), header.html);
writeFileSync(join(out, "footer.html"), footer.html);
// For LocalSettings.php to link from each page's <head>: in site.css, an
// @import would be dropped, since ResourceLoader bundles it after other styles.
writeFileSync(join(out, "fonts-url"), fontsUrl(skin.fonts));

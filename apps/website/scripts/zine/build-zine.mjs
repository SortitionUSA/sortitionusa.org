/*
 * Prints zine.html as public/downloads/sortition-usa-zine.pdf: one letter sheet, landscape,
 * that folds into an eight-page zine (README.md, "The zine").
 *
 *   node scripts/zine/build-zine.mjs
 *
 * The PDF is committed, so a build of the site needs no browser. Run this again after changing
 * the zine, the default skin or the logo. It needs `npx playwright install chromium` once, and
 * the network, for the skin's fonts.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { DEFAULT_SKIN } from "../../../../packages/astro/src/skins/default.ts";
import {
  accentStyle,
  COLOR_GROUPS,
  logoSvg,
  skinCss,
  tokensFrom,
} from "../../../../packages/astro/src/skins/files.ts";

const here = (path) => new URL(path, import.meta.url);
const text = (path) => readFileSync(here(path), "utf8");
const skins = (path) => JSON.parse(text(`../../../../packages/skins/${path}`));
const drawing = (name) => `data:image/png;base64,${readFileSync(here(`${name}.png`)).toString("base64")}`;

const skin = skins(`${DEFAULT_SKIN}/skin.json`);
const values = {
  skin: skinCss(skin, tokensFrom(skins("tokens.json"))),
  mark: logoSvg("logo-mark.svg", skin, skins(`${DEFAULT_SKIN}/logo.json`), skins("mark.json")),
  "qr-home": text("qr-home.svg"),
  "qr-zines": text("qr-zines.svg"),
  "qr-bend": text("qr-bend.svg"),
  assembly: drawing("assembly"),
  scissors: drawing("scissors"),
  ...Object.fromEntries(COLOR_GROUPS.map((group) => [`accent${group}`, accentStyle(group)])),
};
const html = text("zine.html").replace(/\{\{([\w-]+)\}\}/g, (written, name) => {
  if (!(name in values)) throw new Error(`zine.html asks for ${written}, which nothing fills`);
  return values[name];
});

const destination = fileURLToPath(here("../../public/downloads/sortition-usa-zine.pdf"));

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1056, height: 816 } });
  await page.setContent(html, { waitUntil: "networkidle" });

  const problems = await page.evaluate(async () => {
    /* global document, getComputedStyle, Image */
    // The drawings are black on transparent: each is redrawn in its page's accent.
    for (const canvas of document.querySelectorAll("canvas")) {
      const image = new Image();
      image.src = canvas.dataset.drawing;
      await image.decode();
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext("2d");
      context.drawImage(image, 0, 0);
      context.globalCompositeOperation = "source-in";
      context.fillStyle = getComputedStyle(canvas).getPropertyValue("--color-accent");
      context.fillRect(0, 0, canvas.width, canvas.height);
    }

    const fonts = [...document.fonts];
    const families = ["h1", "body"].map((of) => getComputedStyle(document.querySelector(of)).fontFamily);
    return [
      ...families
        .map((family) => family.split(",")[0].replaceAll('"', ""))
        .filter((name) => !fonts.some((f) => f.family.replaceAll('"', "") === name && f.status === "loaded"))
        .map((name) => `The font ${name} didn't load`),
      ...[...document.querySelectorAll(".page")]
        .filter((el) => {
          // Anything past the padding is lost to the printer's margin or the fold.
          const box = el.getBoundingClientRect();
          const margin = parseFloat(getComputedStyle(el).paddingTop) - 1;
          return [...el.querySelectorAll("*:not(title)")].some((child) => {
            const at = child.getBoundingClientRect();
            return (
              at.top < box.top + margin ||
              at.bottom > box.bottom - margin ||
              at.left < box.left + margin ||
              at.right > box.right - margin
            );
          });
        })
        .map((el) => `Page ${el.dataset.page} runs into its margin`),
    ];
  });
  if (problems.length) throw new Error(problems.join("\n"));

  await page.pdf({ path: destination, preferCSSPageSize: true, printBackground: true, tagged: true });
  console.log(`Wrote ${destination}`);
} finally {
  await browser.close();
}

import fs from "node:fs";

export const defaultSkin = "mushroom-forest";

// Every folder in public/skins is a skin. Its skin.css starts with a comment naming it,
// like `/* Mushroom forest (style guide E) */`, and skins are listed in style guide order.
export const skins = fs
  .readdirSync("public/skins", { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map(({ name: slug }) => {
    const css = fs.readFileSync(`public/skins/${slug}/skin.css`, "utf8");
    const [, name = slug, guide = ""] = css.match(/^\/\*\s*(.+?)\s*(?:\(style guide (\w+)\))?\s*\*\//) ?? [];
    return { slug, name, guide };
  })
  .sort((a, b) => (a.guide || a.slug).localeCompare(b.guide || b.slug));

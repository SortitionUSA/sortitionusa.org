import type { Skin, Tokens } from "./files";
import { skinCss } from "./files";
import tokenData from "../../../skins/tokens.json";

export * from "./files";

// tokens.json names its schema beside its groups.
export const tokens = Object.fromEntries(
  Object.entries(tokenData).filter(([key]) => key !== "$schema"),
) as Tokens;

// Every folder in packages/skins with a skin.json is a skin, listed in style guide order.
// The logos are ./logos.ts, apart, so a server importing this for a skin's values doesn't
// carry every skin's outlines too.
const skinData = import.meta.glob<Skin>("../../../skins/*/skin.json", { eager: true, import: "default" });

export const skins = Object.entries(skinData)
  .map(([path, skin]) => ({ slug: path.split("/").at(-2)!, skin }))
  .sort((a, b) => a.skin.styleGuide.letter.localeCompare(b.skin.styleGuide.letter));

/** The skin every site renders with until the skin tester picks another. */
export const DEFAULT_SKIN = "prince-and-friends";

export function skinNamed(slug: string) {
  const found = skins.find((skin) => skin.slug === slug);
  if (!found) throw new Error(`No skin named ${slug} in packages/skins`);
  return found;
}

// For a site's /skins/[skin]/skin.css route, which is prerendered: a skin is files, the same
// on every request.
export const skinCssPaths = () =>
  skins.map(({ slug, skin }) => ({ params: { skin: slug }, props: { body: skinCss(skin, tokens) } }));

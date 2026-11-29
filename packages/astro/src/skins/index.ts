import type { Logo, Mark, Skin, Tokens } from "./files";
import { LOGO_FILES, logoSvg, skinCss } from "./files";
import markData from "../../../skins/mark.json";
import tokenData from "../../../skins/tokens.json";

export * from "./files";

export const mark: Mark = markData;
// tokens.json names its schema beside its groups.
export const tokens = Object.fromEntries(
  Object.entries(tokenData).filter(([key]) => key !== "$schema"),
) as Tokens;

// Every folder in packages/skins with a skin.json is a skin, listed in style guide order.
const skinData = import.meta.glob<Skin>("../../../skins/*/skin.json", { eager: true, import: "default" });
const logoData = import.meta.glob<Logo>("../../../skins/*/logo.json", { eager: true, import: "default" });

export const skins = Object.entries(skinData)
  .map(([path, skin]) => {
    const slug = path.split("/").at(-2)!;
    const logo = logoData[path.replace(/skin\.json$/, "logo.json")];
    if (!logo) throw new Error(`packages/skins/${slug} has a skin.json but no logo.json`);
    return { slug, skin, logo };
  })
  .sort((a, b) => a.skin.styleGuide.letter.localeCompare(b.skin.styleGuide.letter));

export function skinNamed(slug: string) {
  const found = skins.find((skin) => skin.slug === slug);
  if (!found) throw new Error(`No skin named ${slug} in packages/skins`);
  return found;
}

// For a site's /skins/[skin]/skin.css and /skins/[skin]/[file] routes, which are prerendered:
// a skin is files, the same on every request.
export const skinCssPaths = () =>
  skins.map(({ slug, skin }) => ({ params: { skin: slug }, props: { body: skinCss(skin, tokens) } }));

export const logoPaths = () =>
  skins.flatMap(({ slug, skin, logo }) =>
    LOGO_FILES.map((file) => ({
      params: { skin: slug, file },
      props: { body: logoSvg(file, skin, logo, mark) },
    })),
  );

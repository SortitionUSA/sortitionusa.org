import type { Logo, Mark, Skin } from "./skinFiles";
import markData from "../../../../packages/skins/mark.json";

export const defaultSkin = "mushroom-forest";

export const mark: Mark = markData;

// A --dot style for the index-th of a series of dots, cycling through the skin's five color
// groups' dark shades, as the logo's dots do.
export const dotColor = (index: number) => `--dot: var(--color-${(index % 5) + 1}-dark)`;

// Every folder in packages/skins with a skin.json is a skin, listed in style guide order.
const skinData = import.meta.glob<Skin>("../../../../packages/skins/*/skin.json", {
  eager: true,
  import: "default",
});
const logoData = import.meta.glob<Logo>("../../../../packages/skins/*/logo.json", {
  eager: true,
  import: "default",
});

export const skins = Object.entries(skinData)
  .map(([path, skin]) => {
    const slug = path.split("/").at(-2)!;
    const logo = logoData[path.replace(/skin\.json$/, "logo.json")];
    if (!logo) throw new Error(`packages/skins/${slug} has a skin.json but no logo.json`);
    return { slug, skin, logo };
  })
  .sort((a, b) => a.skin.styleGuide.letter.localeCompare(b.skin.styleGuide.letter));

import type { Logo, LogoFile, Mark } from "./files";
import { LOGO_FILES, logoSvg } from "./files";
import { DEFAULT_SKIN, skinNamed, skins } from "./index";
import markData from "../../../skins/mark.json";

export const mark: Mark = markData;

const logoData = import.meta.glob<Logo>("../../../skins/*/logo.json", { eager: true, import: "default" });

export function logoOf(slug: string): Logo {
  const logo = logoData[`../../../skins/${slug}/logo.json`];
  if (!logo) throw new Error(`packages/skins/${slug} has a skin.json but no logo.json`);
  return logo;
}

// For a site's /skins/[skin]/[file] route, which is prerendered like the stylesheet.
export const logoPaths = () =>
  skins.flatMap(({ slug, skin }) =>
    LOGO_FILES.map((file) => ({
      params: { skin: slug, file },
      props: { body: logoSvg(file, skin, logoOf(slug), mark) },
    })),
  );

/** The default skin's logo as markup, for a page built as a string, which can load no image of its own. */
export const defaultLogoSvg = (file: LogoFile): string =>
  logoSvg(file, skinNamed(DEFAULT_SKIN).skin, logoOf(DEFAULT_SKIN), mark);

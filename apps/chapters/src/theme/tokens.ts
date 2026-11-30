import { literalTheme, skinNamed, tokens } from "@sortitionusa/astro/skins/index";

/** The skin a page renders with until the skin tester (SkinHead's script) picks another. */
export const DEFAULT_SKIN = "sortition-green";

const theme = literalTheme(skinNamed(DEFAULT_SKIN).skin, tokens);

/**
 * The default skin's values, as literals, for code that builds HTML as a string.
 *
 * Three places can't use the skin's stylesheet or a `var()`: the magic-link
 * email (Outlook's engine has no custom properties and Gmail strips <style>,
 * so email needs literal values on each element), the sign-in confirmation
 * page (built outside Astro's pipeline, so there is no emitted stylesheet to
 * link, and its CSP is `default-src 'none'` on purpose), and Google's calendar
 * embed, which takes its background as a URL parameter. They read the same
 * data the stylesheet is rendered from, so a restyle reaches them too.
 *
 * Listed by name, rather than exporting the whole theme, so a token those
 * pages need and the skin stops defining fails here at startup rather than
 * reaching an inbox as "undefined".
 */
const USED = [
  "--color-background",
  "--color-surface",
  "--color-text",
  "--color-heading",
  "--color-text-muted",
  "--color-border",
  "--color-accent",
  "--color-accent-hover",
  "--color-accent-soft",
  "--color-accent-contrast",
  "--color-error-surface",
  "--color-error-border",
  "--color-error-text",
  "--font-head",
  "--font-body",
  "--font-size-h2",
  "--line-height-body",
  "--line-height-heading",
  "--letter-spacing-heading",
  "--radius",
  "--radius-lg",
  "--space-3",
  "--space-4",
  "--space-6",
] as const;

export type TokenName = (typeof USED)[number];

export const TOKENS = Object.fromEntries(
  USED.map((name) => {
    const value = theme[name];
    if (value === undefined) throw new Error(`The ${DEFAULT_SKIN} skin defines no ${name}`);
    return [name, value];
  }),
) as Record<TokenName, string>;

/**
 * A token value safe to drop into a double-quoted HTML `style` attribute.
 *
 * The font stacks quote family names the way a stylesheet conventionally
 * does, which closes the attribute early and leaves the rest of the
 * declaration loose in the tag. CSS treats single and double quotes
 * identically, so swapping them is lossless. Use this for anything
 * interpolated into a style attribute; a <style> block can take TOKENS
 * directly.
 */
export function styleValue(name: TokenName): string {
  return TOKENS[name].replace(/"/g, "'");
}

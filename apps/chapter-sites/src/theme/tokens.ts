/**
 * The values in tokens.css, mirrored for code that builds HTML as a string.
 *
 * Two places can't reference the stylesheet and can't use `var()` either:
 * the magic-link email (Outlook's engine has no custom properties and Gmail
 * strips <style>, so email needs literal values on each element) and the
 * sign-in confirmation page (built outside Astro's pipeline, so there is no
 * emitted stylesheet to link, and its CSP is `default-src 'none'` on purpose).
 * Google's calendar embed is a third: it takes its background as a URL
 * parameter, drawn inside a frame our stylesheet can't reach.
 *
 * Those constraints govern how a value reaches the HTML, not where it comes
 * from — so it comes from here, and tests/unit/theme-tokens.spec.ts fails if
 * this and tokens.css ever disagree. Without that, swapping in the real brand
 * palette silently misses the email, which is the one surface nobody looks at
 * while making a visual change. The same test rejects a `var()` on this side,
 * because a token aliased to another token would satisfy the equality check
 * and then arrive in an inbox as the literal text `var(--whatever)`.
 *
 * Keyed by custom property name so the comparison is direct rather than going
 * through a naming convention that could itself drift.
 */
export const TOKENS = {
  "--color-background": "#faf7f2",
  "--color-surface": "#ffffff",
  "--color-text": "#1a1a1a",
  "--color-text-muted": "#6b6560",
  "--color-border": "#e5e0da",
  "--color-accent": "#2d5f3a",
  "--color-accent-hover": "#3a7a4d",
  "--color-accent-soft": "#e8f0ea",
  "--color-accent-contrast": "#ffffff",
  "--color-highlight": "#d4a853",
  "--color-highlight-contrast": "#1a1a1a",
  "--color-error-surface": "#fdf2f2",
  "--color-error-border": "#f5d5d5",
  "--color-error-text": "#c0392b",
  "--font-sans": '"DM Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif',
  "--font-display": '"Fraunces", Georgia, "Times New Roman", serif',
  "--line-height-body": "1.6",
  "--radius": "8px",
  "--radius-lg": "12px",
} as const;

export type TokenName = keyof typeof TOKENS;

/**
 * A token value safe to drop into a double-quoted HTML `style` attribute.
 *
 * The font stacks quote "DM Sans" and "Segoe UI" the way a stylesheet
 * conventionally does, which closes the attribute early and leaves the rest of
 * the declaration loose in the tag. CSS treats single and double quotes
 * identically, so swapping them is lossless. Use this for anything interpolated
 * into a style attribute; a <style> block can take TOKENS directly.
 */
export function styleValue(name: TokenName): string {
  return TOKENS[name].replace(/"/g, "'");
}

/**
 * The values in tokens.css, mirrored for code that builds HTML as a string.
 *
 * Two places can't reference the stylesheet and can't use `var()` either:
 * the magic-link email (Outlook's engine has no custom properties and Gmail
 * strips <style>, so email needs literal values on each element) and the
 * sign-in confirmation page (built outside Astro's pipeline, so there is no
 * emitted stylesheet to link, and its CSP is `default-src 'none'` on purpose).
 *
 * Those constraints govern how a value reaches the HTML, not where it comes
 * from — so it comes from here, and tests/unit/theme-tokens.spec.ts fails if
 * this and tokens.css ever disagree. Without that, swapping in the real brand
 * palette silently misses the email, which is the one surface nobody looks at
 * while making a visual change.
 *
 * Keyed by custom property name so the comparison is direct rather than going
 * through a naming convention that could itself drift.
 */
export const TOKENS = {
  "--color-background": "#ffffff",
  "--color-surface": "#f7f7f5",
  "--color-text": "#1a1a1a",
  "--color-text-muted": "#5b5b5b",
  "--color-border": "#e2e2e0",
  "--color-accent": "#1f4e5f",
  "--color-accent-contrast": "#ffffff",
  "--color-error-surface": "#fdeaea",
  "--color-error-border": "#e0b4b4",
  "--color-error-text": "#7a2e2e",
  "--font-sans": '-apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif',
  "--radius": "4px",
} as const;

export type TokenName = keyof typeof TOKENS;

/**
 * A token value safe to drop into a double-quoted HTML `style` attribute.
 *
 * --font-sans quotes "Segoe UI" the way a stylesheet conventionally does,
 * which closes the attribute early and leaves the rest of the declaration
 * loose in the tag. CSS treats single and double quotes identically, so
 * swapping them is lossless. Use this for anything interpolated into a style
 * attribute; a <style> block can take TOKENS directly.
 */
export function styleValue(name: TokenName): string {
  return TOKENS[name].replace(/"/g, "'");
}

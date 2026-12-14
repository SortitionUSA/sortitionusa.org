import { escapeHtml } from "../html";
import { styleValue } from "../skins/tokens";

/**
 * The one look every email we send has: a heading, a paragraph or two, a
 * button, the button's URL written out, and a muted footer.
 *
 * Every value here is a literal from ../skins/tokens.ts rather than a `var()`:
 * Outlook renders through Word, which has no custom properties, and Gmail
 * strips <style> blocks, so email styling has to be inline and already
 * resolved. styleValue(), not TOKENS, because these land in `style="..."`
 * attributes.
 *
 * Every string is text, escaped here: a heading can carry a chapter's
 * display_name, which is operator input, and a value that reaches markup goes
 * through the escaper regardless of how trustworthy its source looks today.
 *
 * The URL appears in full under the button, as the text of the link that
 * points to it. A lone button hides where it goes, which is both the thing a
 * cautious recipient can't check and the thing a filter scores against a
 * phishing profile; link text that matches its own href is the opposite
 * signal. It is also the fallback when a client strips the button's styling
 * into invisibility.
 */
export interface EmailLayout {
  heading: string;
  paragraphs: string[];
  button: { label: string; href: string };
  /** Said before the written-out URL, as "Or paste this link into your browser:". */
  linkNote?: string;
  footer: string;
}

export function emailHtml(layout: EmailLayout): string {
  const muted = `color: ${styleValue("--color-text-muted")}; font-size: 13px;`;
  const href = escapeHtml(layout.button.href);
  const note = layout.linkNote ? `${escapeHtml(layout.linkNote)}<br />\n        ` : "";
  return `
    <div style="font-family: ${styleValue("--font-body")}; color: ${styleValue("--color-text")}; max-width: 480px; margin: 0 auto;">
      <h1 style="font-size: 20px;">${escapeHtml(layout.heading)}</h1>${layout.paragraphs
        .map(
          (paragraph) => `
      <p>${escapeHtml(paragraph)}</p>`,
        )
        .join("")}
      <p>
        <a href="${href}" style="display: inline-block; padding: 12px 20px; background: ${styleValue("--color-accent")}; color: ${styleValue("--color-accent-contrast")}; text-decoration: none; border-radius: ${styleValue("--radius")};">
          ${escapeHtml(layout.button.label)}
        </a>
      </p>
      <p style="${muted}">
        ${note}<a href="${href}" style="color: ${styleValue("--color-text-muted")}; word-break: break-all;">${href}</a>
      </p>
      <p style="${muted}">${escapeHtml(layout.footer)}</p>
    </div>
  `;
}

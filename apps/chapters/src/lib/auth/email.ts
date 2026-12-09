import { escapeHtml } from "@sortitionusa/astro/html";
import { styleValue } from "@sortitionusa/astro/skins/tokens";

/** What sending a magic link needs from the environment (wrangler.jsonc's vars and secrets). */
export interface EmailEnv {
  RESEND_API_KEY: string;
  RESEND_FROM_EMAIL: string;
  RESEND_FROM_NAME: string;
  /**
   * Optional: set where an environment names a mailbox someone reads (staging
   * does), left unset elsewhere rather than pointed at an address that bounces.
   * The From address is a no-reply on a domain that need not accept mail at
   * all (sortitionusa.dev publishes no MX), so replying to it fails silently
   * from the sender's point of view.
   */
  RESEND_REPLY_TO_EMAIL?: string;
}

export interface MagicLinkEmailOptions {
  link: string;
  purpose: "login" | "signup";
  chapterName?: string;
  /** A sign-up whose form asked for news: confirming subscribes, so the mail says so. */
  acceptsMarketing?: boolean;
}

/**
 * The form's box was ticked by whoever filled it in, who needn't own the
 * inbox; the click that confirms is the owner's, so it has to be told what
 * it agrees to.
 */
function subscribeNote(opts: MagicLinkEmailOptions): string | null {
  return opts.purpose === "signup" && opts.acceptsMarketing
    ? "Confirming also signs you up for news from Sortition USA by email."
    : null;
}

const EXPIRY_NOTE = "This link expires in 15 minutes and can only be used once.";

/**
 * The chapter accent isn't used even when the link is for a chapter. A magic
 * link is minted on the accounts host and is equally valid for someone who
 * belongs to several chapters, so the mail speaks for Sortition USA rather
 * than dressing up as whichever chapter happened to send it.
 */
function magicLinkHeading(opts: MagicLinkEmailOptions): string {
  return opts.purpose === "signup"
    ? `Confirm your sign-up${opts.chapterName ? ` for ${opts.chapterName}` : ""}`
    : "Log in to your account";
}

/**
 * Every value here is a literal from packages/astro/src/skins/tokens.ts rather than a
 * `var()`: Outlook renders through Word, which has no custom properties, and
 * Gmail strips <style> blocks, so email styling has to be inline and already
 * resolved. tokens.ts reads them from the same skin the app's stylesheet is
 * rendered from, which is what keeps this in step with the app.
 * styleValue(), not TOKENS, because these land in `style="..."` attributes.
 *
 * The heading carries a chapter's display_name, which is operator input, and
 * the link is escaped for the same reason the rest of the app escapes: a
 * value that reaches markup goes through the escaper regardless of how
 * trustworthy its source looks today.
 *
 * The URL appears in full under the button, as the text of the link that
 * points to it. A lone "Continue" button hides where it goes, which is both
 * the thing a cautious recipient can't check and the thing a filter scores
 * against a phishing profile; link text that matches its own href is the
 * opposite signal. It is also the fallback when a client strips the button's
 * styling into invisibility. Keep it in step with magicLinkEmailText().
 */
export function magicLinkEmailHtml(opts: MagicLinkEmailOptions): string {
  const heading = escapeHtml(magicLinkHeading(opts));
  const link = escapeHtml(opts.link);
  return `
    <div style="font-family: ${styleValue("--font-body")}; color: ${styleValue("--color-text")}; max-width: 480px; margin: 0 auto;">
      <h1 style="font-size: 20px;">${heading}</h1>
      <p>Click the button below. ${EXPIRY_NOTE}</p>${
        subscribeNote(opts)
          ? `
      <p>${escapeHtml(subscribeNote(opts)!)}</p>`
          : ""
      }
      <p>
        <a href="${link}" style="display: inline-block; padding: 12px 20px; background: ${styleValue("--color-accent")}; color: ${styleValue("--color-accent-contrast")}; text-decoration: none; border-radius: ${styleValue("--radius")};">
          Continue
        </a>
      </p>
      <p style="color: ${styleValue("--color-text-muted")}; font-size: 13px;">
        Or paste this link into your browser:<br />
        <a href="${link}" style="color: ${styleValue("--color-text-muted")}; word-break: break-all;">${link}</a>
      </p>
      <p style="color: ${styleValue("--color-text-muted")}; font-size: 13px;">If you didn't request this, you can ignore this email.</p>
    </div>
  `;
}

/** The text/plain half of the same message. See magicLinkEmailHtml(). */
export function magicLinkEmailText(opts: MagicLinkEmailOptions): string {
  return [
    magicLinkHeading(opts),
    "",
    `Open the link below to continue. ${EXPIRY_NOTE}`,
    ...(subscribeNote(opts) ? ["", subscribeNote(opts)!] : []),
    "",
    opts.link,
    "",
    "If you didn't request this, you can ignore this email.",
    "",
  ].join("\n");
}

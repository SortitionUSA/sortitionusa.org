import { emailHtml } from "@sortitionusa/astro/email/layout";
import type { ResendEnv } from "@sortitionusa/astro/email/send";

/** What sending a magic link needs from the environment (wrangler.jsonc's vars and secrets). */
export type EmailEnv = ResendEnv;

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
const IGNORE_NOTE = "If you didn't request this, you can ignore this email.";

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
 * In the layout every email has (packages/astro/src/email/layout.ts, which
 * says why it looks as it does). Keep it in step with magicLinkEmailText().
 */
export function magicLinkEmailHtml(opts: MagicLinkEmailOptions): string {
  const note = subscribeNote(opts);
  return emailHtml({
    heading: magicLinkHeading(opts),
    paragraphs: [`Click the button below. ${EXPIRY_NOTE}`, ...(note ? [note] : [])],
    button: { label: "Continue", href: opts.link },
    linkNote: "Or paste this link into your browser:",
    footer: IGNORE_NOTE,
  });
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
    IGNORE_NOTE,
    "",
  ].join("\n");
}

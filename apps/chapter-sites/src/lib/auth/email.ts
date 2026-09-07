import { styleValue } from "../../theme/tokens";

export interface EmailEnv {
  RESEND_API_KEY: string;
  RESEND_FROM_EMAIL: string;
}

export interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
}

export async function sendEmail(env: EmailEnv, input: SendEmailInput): Promise<void> {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: env.RESEND_FROM_EMAIL,
      to: input.to,
      subject: input.subject,
      html: input.html,
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Resend API error (${response.status}): ${body}`);
  }
}

/**
 * Every value here is a literal from src/theme/tokens.ts rather than a
 * `var()`: Outlook renders through Word, which has no custom properties, and
 * Gmail strips <style> blocks, so email styling has to be inline and already
 * resolved. Taking the literals from the mirror is what keeps this in step
 * with the app — tests/unit/theme-tokens.spec.ts guards the mirror itself.
 * styleValue(), not TOKENS, because these land in `style="..."` attributes.
 *
 * The chapter accent isn't used even when the link is for a chapter. A
 * magic link is minted on the global host and is equally valid for someone
 * who belongs to several chapters, so the mail speaks for Sortition USA
 * rather than dressing up as whichever chapter happened to send it.
 */
export function magicLinkEmailHtml(opts: {
  link: string;
  purpose: "login" | "signup";
  chapterName?: string;
}): string {
  const heading =
    opts.purpose === "signup"
      ? `Confirm your sign-up${opts.chapterName ? ` for ${opts.chapterName}` : ""}`
      : "Log in to your account";
  return `
    <div style="font-family: ${styleValue("--font-sans")}; color: ${styleValue("--color-text")}; max-width: 480px; margin: 0 auto;">
      <h1 style="font-size: 20px;">${heading}</h1>
      <p>Click the button below. This link expires in 15 minutes and can only be used once.</p>
      <p>
        <a href="${opts.link}" style="display: inline-block; padding: 12px 20px; background: ${styleValue("--color-accent")}; color: ${styleValue("--color-accent-contrast")}; text-decoration: none; border-radius: ${styleValue("--radius")};">
          Continue
        </a>
      </p>
      <p style="color: ${styleValue("--color-text-muted")}; font-size: 13px;">If you didn't request this, you can ignore this email.</p>
    </div>
  `;
}

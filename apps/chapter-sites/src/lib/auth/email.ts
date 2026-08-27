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
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 480px; margin: 0 auto;">
      <h1 style="font-size: 20px;">${heading}</h1>
      <p>Click the button below. This link expires in 15 minutes and can only be used once.</p>
      <p>
        <a href="${opts.link}" style="display: inline-block; padding: 12px 20px; background: #1f2933; color: #ffffff; text-decoration: none; border-radius: 4px;">
          Continue
        </a>
      </p>
      <p style="color: #6b7280; font-size: 13px;">If you didn't request this, you can ignore this email.</p>
    </div>
  `;
}

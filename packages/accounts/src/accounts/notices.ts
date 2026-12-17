import { emailHtml } from "@sortitionusa/astro/email/layout";
import { senderOf, sendEmail, type Email, type ResendEnv } from "@sortitionusa/astro/email/send";

/** What sending a notice needs from the app doing it: without a key, locally, nothing is sent. */
export type NoticeEnv = Omit<ResendEnv, "RESEND_API_KEY"> & { RESEND_API_KEY?: string; DB: D1Database };

/** An email saying one thing, with a button to act on it and a footer saying why it came. */
export function noticeEmail(
  to: string,
  said: { heading: string; sentence: string; button: { label: string; href: string } },
  footer: string,
): Omit<Email, "from"> {
  const { heading, sentence, button } = said;
  return {
    to,
    subject: heading,
    html: emailHtml({ heading, paragraphs: [sentence], button, footer }),
    text: [heading, "", sentence, "", `${button.label}: ${button.href}`, "", footer, ""].join("\n"),
  };
}

/**
 * Makes and sends notices after the response, so what they tell of never waits on Resend or fails
 * for it. One that doesn't go leaves the others be.
 */
export function sendNoticesLater(
  scope: { env: NoticeEnv; waitUntil: (promise: Promise<unknown>) => void },
  make: () => Promise<Omit<Email, "from">[]>,
): void {
  scope.waitUntil(
    sendNotices(scope.env, make).catch((error) => console.error("Couldn't send notices", error)),
  );
}

async function sendNotices(env: NoticeEnv, make: () => Promise<Omit<Email, "from">[]>): Promise<void> {
  const notices = await make();
  if (notices.length === 0) return;
  const apiKey = env.RESEND_API_KEY;
  if (!apiKey) {
    console.info(`No RESEND_API_KEY: not sending ${notices.length} notice(s): ${notices[0]!.subject}`);
    return;
  }
  const sent = await Promise.allSettled(
    notices.map((notice) => sendEmail(apiKey, { ...senderOf(env), ...notice })),
  );
  for (const result of sent) {
    if (result.status === "rejected") console.error("Couldn't send a notice", result.reason);
  }
}

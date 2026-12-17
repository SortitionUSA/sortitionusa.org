import { senderOf, sendEmail, type Email, type ResendEnv } from "@sortitionusa/astro/email/send";

/** What sending admins a notice needs from the app doing it: without a key, locally, nothing is sent. */
export type NoticeEnv = Omit<ResendEnv, "RESEND_API_KEY"> & { RESEND_API_KEY?: string; DB: D1Database };

/**
 * Makes and sends notices after the response, so what they tell of never waits on Resend or fails
 * for it. One that doesn't go leaves the others be.
 */
export function sendNoticesLater(
  scope: { env: NoticeEnv; waitUntil: (promise: Promise<unknown>) => void },
  make: () => Promise<Omit<Email, "from">[]>,
): void {
  scope.waitUntil(
    sendNotices(scope.env, make).catch((error) => console.error("Couldn't tell admins", error)),
  );
}

async function sendNotices(env: NoticeEnv, make: () => Promise<Omit<Email, "from">[]>): Promise<void> {
  const notices = await make();
  if (notices.length === 0) return;
  const apiKey = env.RESEND_API_KEY;
  if (!apiKey) {
    console.info(`No RESEND_API_KEY: not telling ${notices.length} admin(s): ${notices[0]!.subject}`);
    return;
  }
  const sent = await Promise.allSettled(
    notices.map((notice) => sendEmail(apiKey, { ...senderOf(env), ...notice })),
  );
  for (const result of sent) {
    if (result.status === "rejected") console.error("Couldn't tell an admin", result.reason);
  }
}

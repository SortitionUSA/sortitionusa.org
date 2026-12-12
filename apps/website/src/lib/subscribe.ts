// Subscribing to the newsletter, apart from its page (src/pages/subscribe.astro): the address is
// mailed a link, and only confirming it there puts the address on the mailing list, so nobody can
// subscribe an address that isn't theirs. Each link is a row of newsletter_confirmations
// (packages/database's migration 0033).

import { generateToken, hashToken } from "@sortitionusa/accounts/auth/tokens";
import type { Email } from "@sortitionusa/astro/email/send";
import { escapeHtml } from "@sortitionusa/astro/html";

/** How long a confirmation link stays good. */
const CONFIRMATION_TTL = "+2 days";

/** A new confirmation for `email`: the raw token its link carries, kept here only as its hash. */
export async function startConfirmation(db: D1Database, email: string): Promise<string> {
  const token = generateToken();
  await db
    .prepare(
      `INSERT INTO newsletter_confirmations (token_hash, email, expires_at)
       VALUES (?, ?, datetime('now', '${CONFIRMATION_TTL}'))`,
    )
    .bind(await hashToken(token), email)
    .run();
  return token;
}

/**
 * Consumes a confirmation link's token in one conditional UPDATE, so it confirms once and an
 * expired one not at all: the address it confirms, or null.
 */
export async function confirm(db: D1Database, token: string): Promise<string | null> {
  const row = await db
    .prepare(
      `UPDATE newsletter_confirmations SET confirmed_at = datetime('now')
       WHERE token_hash = ? AND confirmed_at IS NULL AND expires_at > datetime('now')
       RETURNING email`,
    )
    .bind(await hashToken(token))
    .first<{ email: string }>();
  return row?.email ?? null;
}

/** The email asking `to` to confirm, linking to `link`. */
export function confirmationEmail(to: string, link: string): Omit<Email, "from" | "replyTo"> {
  const ask = "Confirm that you’d like Sortition USA’s newsletter:";
  const unasked = "If you didn’t ask for it, ignore this email and nothing will be sent.";
  return {
    to,
    subject: "Confirm your subscription",
    text: `${ask}\n\n${link}\n\n${unasked}`,
    html: `<p>${escapeHtml(ask)}</p><p><a href="${escapeHtml(link)}">Confirm your subscription</a></p><p>${escapeHtml(unasked)}</p>`,
  };
}

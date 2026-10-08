/**
 * The conversation between the chapters embed and the Squarespace page that
 * frames it, as plain data so it can be tested without a browser.
 *
 * The frame says when each of its pages is ready and when it is leaving one,
 * so the parent can show it only while a working page is in it — a page that
 * failed never says ready, and the parent can't look inside to tell. It also
 * reports how tall it is, and the page answers with the
 * email of the Squarespace member viewing it. That email is a convenience and
 * nothing more — it fills in the address on a sign-in form, which still sends
 * a link to that inbox. Squarespace learns it in the visitor's own browser,
 * where anyone can rewrite it, so it must never be read as proof of who is
 * there.
 */

export const EMBED_READY = "sortition-embed:ready";
export const EMBED_HEIGHT = "sortition-embed:height";
export const EMBED_LEAVING = "sortition-embed:leaving";
export const EMBED_MEMBER = "sortition-embed:member";

/** RFC 5321's limit on a forward path, which is the longest address a mail
 * server will take. */
const MAX_EMAIL_LENGTH = 254;

export interface IncomingMessage {
  origin: string;
  /** Who sent it — compared by identity with the frame's own parent. */
  source: unknown;
  data: unknown;
}

/**
 * The member's email from a message, or null if the message isn't one we
 * accept.
 *
 * Both the origin and the source are checked. The origin says the message
 * came from a page we allow to frame us; the source says it came from *our*
 * parent, rather than from another window on that origin — a popup it opened,
 * say — that happens to hold a reference to this frame.
 */
export function memberEmailFrom(
  message: IncomingMessage,
  allowedOrigins: readonly string[],
  parent: unknown,
): string | null {
  if (!allowedOrigins.includes(message.origin)) return null;
  if (message.source !== parent) return null;

  const data = message.data;
  if (typeof data !== "object" || data === null) return null;
  if ((data as { type?: unknown }).type !== EMBED_MEMBER) return null;

  const email = (data as { email?: unknown }).email;
  if (typeof email !== "string") return null;
  const trimmed = email.trim();
  if (trimmed.length > MAX_EMAIL_LENGTH || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return null;
  return trimmed;
}

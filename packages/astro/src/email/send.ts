/**
 * Sending an email through Resend, for every project that sends one: the
 * chapter sites' magic links and the website's contact form. Each passes its
 * own environment's key and sender; the From header and the request are built
 * here, once.
 */

export interface EmailEnv {
  RESEND_API_KEY: string;
  RESEND_FROM_EMAIL: string;
  RESEND_FROM_NAME: string;
  /**
   * Optional: set where an environment names a mailbox someone reads (staging
   * does), left unset elsewhere rather than pointed at an address that bounces.
   */
  RESEND_REPLY_TO_EMAIL?: string;
}

export interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
  text: string;
  /**
   * Where replies to this one message go, over the environment's
   * RESEND_REPLY_TO_EMAIL: the website's contact form replies to whoever
   * wrote in.
   */
  replyTo?: string;
}

// What every header this assembles goes through: control characters dropped.
// no-control-regex guards against a control character reaching a pattern by
// accident. Here they are precisely what is being removed, so the rule is off
// for this line only.
// eslint-disable-next-line no-control-regex
const strip = (value: string) => value.replace(/[\u0000-\u001F\u007F-\u009F]/g, "");

/**
 * `"Display Name" <address>`, with the name always quoted.
 *
 * RFC 5322 gives `()<>[]:;@\,."` special meaning in an unquoted display name,
 * and ours name the environment: `Sortition USA (staging)` unquoted parses as
 * the name `Sortition USA` followed by a comment, so the part that says which
 * environment sent it is exactly the part that disappears. Quoting every name
 * beats deciding per name, and a quoted bare word is still a bare word.
 */
export function formatFromHeader(name: string, address: string): string {
  // Control characters are dropped before quoting. Quoting does not neutralise
  // a CR or LF: a newline inside the display name ends the From header and
  // starts whatever the rest of the name says, which is how a header becomes
  // two. Both values are static env vars today and JSON.stringify would escape
  // them on the way to Resend, so nothing reaches this — but the header is
  // assembled here, so the guard belongs here rather than in each caller, and
  // it is what keeps this safe the day the name is per-chapter.
  return `"${strip(name).replace(/[\\"]/g, (char) => `\\${char}`)}" <${strip(address)}>`;
}

export async function sendEmail(env: EmailEnv, input: SendEmailInput): Promise<void> {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: formatFromHeader(env.RESEND_FROM_NAME, env.RESEND_FROM_EMAIL),
      to: input.to,
      subject: strip(input.subject),
      html: input.html,
      // Resend turns this into the multipart/alternative text part. An
      // HTML-only body is a spam signal by itself, and the two bodies each have
      // to stand alone: this is what a text-only client shows.
      text: input.text,
      // The From address is a no-reply on a domain that need not accept mail
      // at all (sortitionusa.dev publishes no MX), so replying to it fails
      // silently from the sender's point of view. Where an environment names
      // a mailbox someone reads, point replies at that instead.
      // A message's own replyTo wins: it is someone's address, typed into a
      // form, so it goes through the same guard as the From header.
      ...(input.replyTo || env.RESEND_REPLY_TO_EMAIL
        ? { reply_to: strip(input.replyTo || env.RESEND_REPLY_TO_EMAIL!) }
        : {}),
    }),
    // The request that sends it waits on this, so a stalled Resend can't hold it long.
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Resend API error (${response.status}): ${body}`);
  }
}

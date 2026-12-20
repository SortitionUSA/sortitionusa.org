/**
 * Sending an email through Resend. The caller passes its own key and sender;
 * the headers and the request are built here, once.
 */

/** What sending needs from the environment (each app's wrangler.jsonc vars and secrets). */
export interface ResendEnv {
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

/** Who an email from this environment comes from, and where a reply to it goes. */
export function senderOf(env: Omit<ResendEnv, "RESEND_API_KEY">): Pick<Email, "from" | "replyTo"> {
  return {
    from: { name: env.RESEND_FROM_NAME, address: env.RESEND_FROM_EMAIL },
    replyTo: env.RESEND_REPLY_TO_EMAIL,
  };
}

export interface Email {
  /** The display name and address the email comes from. */
  from: { name: string; address: string };
  to: string;
  /** Where a reply goes, if not to `from`. */
  replyTo?: string;
  subject: string;
  html: string;
  text: string;
}

// Every header built here goes through this: control characters dropped.
// Quoting does not neutralise a CR or LF: a newline in a header value ends the
// header and starts whatever follows, which is how one header becomes two. The
// subject and Reply-To can carry what someone typed into a form, so the guard
// is applied here rather than left to each caller.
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
  return `"${strip(name).replace(/[\\"]/g, (char) => `\\${char}`)}" <${strip(address)}>`;
}

/** An email as Resend takes it. */
function payloadOf(email: Email) {
  return {
    from: formatFromHeader(email.from.name, email.from.address),
    to: email.to,
    subject: strip(email.subject),
    html: email.html,
    // Resend turns this into the multipart/alternative text part. An
    // HTML-only body is a spam signal by itself, and the two bodies each have
    // to stand alone: this is what a text-only client shows.
    text: email.text,
    // Absent rather than empty when there's none: an empty reply_to would set
    // a Reply-To header to nothing, worse than having none.
    ...(email.replyTo ? { reply_to: strip(email.replyTo) } : {}),
  };
}

async function post(
  apiKey: string,
  path: string,
  body: unknown,
  headers?: Record<string, string>,
): Promise<Response> {
  const response = await fetch(`https://api.resend.com${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      ...headers,
    },
    body: JSON.stringify(body),
    // The request that sends it waits on this, so a stalled Resend can't hold it long.
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    throw new Error(`Resend API error (${response.status}): ${await response.text()}`);
  }
  return response;
}

/** Sends `email`, throwing on anything but a 2xx so a misconfigured sender surfaces. */
export async function sendEmail(apiKey: string, email: Email): Promise<void> {
  await post(apiKey, "/emails", payloadOf(email));
}

/** The most emails Resend takes in one request. */
export const MAX_EMAILS_AT_ONCE = 100;

/**
 * Sends up to MAX_EMAILS_AT_ONCE emails in one request, throwing if none were sent. One Resend won't
 * take, its address malformed, say, is logged and left out, where its default is to refuse them all.
 */
export async function sendEmails(apiKey: string, emails: readonly Email[]): Promise<void> {
  const response = await post(apiKey, "/emails/batch", emails.map(payloadOf), {
    "x-batch-validation": "permissive",
  });
  const { errors = [] } = (await response.json()) as { errors?: { message: string }[] };
  for (const { message } of errors) console.error("Resend refused an email", message);
}

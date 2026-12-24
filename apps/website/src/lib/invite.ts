// The invite page's work, apart from its page (src/pages/invite.astro): reading what was sent,
// and the link that opens the visitor's own email with the invite written. The site sends no
// invite itself, so it never emails a stranger's words to a stranger's list, and keeps nothing
// of it: a count of each signed-in member's invites waits for the chapters app and this site to
// be one, when the invite can see who is signed in.

import { EMAIL_ADDRESS } from "./emailAddress.mjs";
import { formText } from "./form";

export interface Invite {
  name: string;
  /** The addresses as typed: a browser sends an `<input type="email" multiple>` comma-separated. */
  emails: string;
  subject: string;
  message: string;
}

export type InviteField = keyof Invite;

/** The most friends one invite goes to, as on Squarespace's page. */
export const MAX_EMAILS = 10;

// The most each field takes, as the form's maxlength says too: for the addresses, room for
// MAX_EMAILS of the longest an address can be, and a separator each.
export const LIMITS: Record<InviteField, number> = {
  name: 100,
  emails: MAX_EMAILS * 256,
  subject: 200,
  message: 5000,
};

// Squarespace's "Spread the Word" page's invite, word for word, which the visitor can change.
export const DEFAULT_SUBJECT = "You're invited to join Sortition USA!";
export const DEFAULT_MESSAGE = `Hey! I know how much you care about democracy. I do too, that's why I'm a part of a vision for a better future: Sortition USA. I hope you will check it out and consider joining. Let me know if you have any questions!

Here is the link: sortitionusa.org

See you there!`;

/** The separate addresses in what was typed, each once, in the order given. */
export function splitEmails(emails: string): string[] {
  const seen = new Set<string>();
  return emails
    .split(/[\s,;]+/)
    .filter((email) => email && !seen.has(email.toLowerCase()) && seen.add(email.toLowerCase()));
}

/**
 * The longest link an invite may open. The whole invite goes in it, and a longer one is cut
 * short or refused by some email apps and webmail, and by Windows' mailto handlers past 2,048.
 */
export const MAX_URL_LENGTH = 2000;

/**
 * What a sent form holds, trimmed: its addresses, where to send it from (the device's own
 * email app unless a known place was asked for), and what's wrong with it, by field.
 */
export function readInvite(form: FormData): {
  values: Invite;
  emails: string[];
  via: Sender;
  errors: Partial<Record<InviteField, string>>;
} {
  const text = (name: InviteField) => formText(form, name);
  const values: Invite = {
    name: text("name"),
    emails: text("emails"),
    subject: text("subject"),
    message: text("message"),
  };
  const emails = splitEmails(values.emails);
  const errors: Partial<Record<InviteField, string>> = {};
  for (const field of Object.keys(LIMITS) as InviteField[]) {
    if (!values[field]) errors[field] = "This is required.";
    else if (values[field].length > LIMITS[field])
      errors[field] = `Keep this under ${LIMITS[field]} characters.`;
  }
  if (!errors.emails) {
    if (emails.length > MAX_EMAILS) errors.emails = `Invite up to ${MAX_EMAILS} people at a time.`;
    else if (!emails.every((email) => EMAIL_ADDRESS.test(email))) {
      errors.emails = "Enter email addresses, like name@example.com, separated by commas.";
    }
  }
  const asked = form.get("via");
  const via = isSender(asked) ? asked : "app";
  if (
    Object.keys(errors).length === 0 &&
    composeUrl(via, emails, values.subject, values.message).length > MAX_URL_LENGTH
  ) {
    errors.message = "Shorten the subject or message: it’s too long to send by email.";
  }
  return { values, emails, via, errors };
}

// A query string with spaces as %20: an email app reads + as itself.
const query = (fields: Record<string, string>) =>
  new URLSearchParams(fields).toString().replace(/\+/g, "%20");

/**
 * Where an invite can be sent from, as Squarespace's page offered: each button's label, and the
 * link that opens that place with the invite written, a web page or the device's own email app.
 */
export const SENDERS = {
  gmail: {
    label: "Send via Gmail",
    url: (to: string[], subject: string, body: string) =>
      `https://mail.google.com/mail/?${query({ view: "cm", to: to.join(","), su: subject, body })}`,
  },
  outlook: {
    label: "Send via Outlook",
    url: (to: string[], subject: string, body: string) =>
      `https://outlook.live.com/mail/0/deeplink/compose?${query({ to: to.join(","), subject, body })}`,
  },
  yahoo: {
    label: "Send via Yahoo",
    url: (to: string[], subject: string, body: string) =>
      `https://compose.mail.yahoo.com/?${query({ to: to.join(","), subject, body })}`,
  },
  app: {
    label: "Send via mail app",
    // An address keeps its @, which some email apps read literally rather than decoding.
    url: (to: string[], subject: string, body: string) =>
      `mailto:${to.map((email) => encodeURIComponent(email).replace(/%40/g, "@")).join(",")}?${query({ subject, body })}`,
  },
} as const;

export type Sender = keyof typeof SENDERS;

/**
 * Where the senders' links go, as CSP sources: /invite answers a POST without a script with a
 * redirect to one, which its form-action has to admit (src/lib/accountRequest.ts).
 */
export const SENDER_SOURCES = Object.values(SENDERS)
  .map(({ url }) => {
    const link = new URL(url([], "", ""));
    return link.protocol === "mailto:" ? "mailto:" : link.origin;
  })
  .join(" ");

export const isSender = (value: unknown): value is Sender =>
  typeof value === "string" && Object.hasOwn(SENDERS, value);

/** The link that opens `via` with the invite written. */
export function composeUrl(via: Sender, emails: string[], subject: string, message: string): string {
  return SENDERS[via].url(emails, subject, message);
}

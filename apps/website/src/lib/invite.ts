// The invite page's work, apart from its page (src/pages/invite.astro): reading what was sent,
// keeping who invited whom, and the links that open the visitor's own email with the invite
// written. The site sends no invite itself, so it never emails a stranger's words to a
// stranger's list.

import { EMAIL_ADDRESS } from "./emailAddress.mjs";

export interface Invite {
  name: string;
  /** The addresses as typed: a browser sends an `<input type="email" multiple>` comma-separated. */
  emails: string;
  subject: string;
  message: string;
}

export type InviteField = keyof Invite;

// The most each field takes, as the form's maxlength says too.
export const LIMITS: Record<InviteField, number> = {
  name: 100,
  emails: 2600,
  subject: 200,
  message: 5000,
};

/** The most friends one invite goes to, as on Squarespace's page. */
export const MAX_EMAILS = 10;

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

/** What a sent form holds, trimmed, its addresses, and what's wrong with it, by field. */
export function readInvite(form: FormData): {
  values: Invite;
  emails: string[];
  errors: Partial<Record<InviteField, string>>;
} {
  const text = (name: InviteField) => {
    const value = form.get(name);
    return typeof value === "string" ? value.replace(/\r\n?/g, "\n").trim() : "";
  };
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
  return { values, emails, errors };
}

/** Keeps who invited whom. */
export async function saveInvite(db: D1Database, name: string, emails: string[]): Promise<void> {
  await db
    .prepare(`INSERT INTO invites (sender_name, emails) VALUES (?, ?)`)
    .bind(name, emails.join(", "))
    .run();
}

export interface ComposeLink {
  label: string;
  href: string;
  /** Whether it's a web page, opened in a new tab, rather than the device's own email app. */
  web: boolean;
}

/** A link to each place Squarespace's page offered to send from, with the invite written. */
export function composeLinks(emails: string[], subject: string, message: string): ComposeLink[] {
  const to = emails.join(",");
  const query = (fields: Record<string, string>) =>
    new URLSearchParams(fields).toString().replace(/\+/g, "%20");
  return [
    {
      label: "Send via Gmail",
      href: `https://mail.google.com/mail/?${query({ view: "cm", to, su: subject, body: message })}`,
      web: true,
    },
    {
      label: "Send via Outlook",
      href: `https://outlook.live.com/mail/0/deeplink/compose?${query({ to, subject, body: message })}`,
      web: true,
    },
    {
      label: "Send via Yahoo",
      href: `https://compose.mail.yahoo.com/?${query({ to, subject, body: message })}`,
      web: true,
    },
    {
      label: "Send invite",
      // An address keeps its @, which some email apps read literally rather than decoding.
      href: `mailto:${emails.map((email) => encodeURIComponent(email).replace(/%40/g, "@")).join(",")}?${query({ subject, body: message })}`,
      web: false,
    },
  ];
}

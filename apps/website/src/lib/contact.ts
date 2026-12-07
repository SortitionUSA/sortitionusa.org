// The contact form's work, apart from its page (src/pages/contact.astro): reading what was sent,
// checking it came from a person, keeping it in the database and emailing it to the
// organization. Each environment's addresses and keys are vars and secrets in wrangler.jsonc.

export interface ContactMessage {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  message: string;
}

export type ContactField = keyof ContactMessage;

// The most each field takes, as the form's maxlength says too: room for any real name, address
// or message, and a cap on what a stranger can make the site store and send.
export const LIMITS: Record<ContactField, number> = {
  firstName: 100,
  lastName: 100,
  email: 254,
  phone: 40,
  message: 5000,
};

const REQUIRED: ContactField[] = ["firstName", "lastName", "email", "message"];

// The same rough test a browser's type="email" makes: something, an @, something with a dot.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** What a sent form holds, trimmed, and what's wrong with it, by field; none wrong is `{}`. */
export function readContact(form: FormData): {
  values: ContactMessage;
  errors: Partial<Record<ContactField, string>>;
} {
  const text = (name: ContactField) => {
    const value = form.get(name);
    return typeof value === "string" ? value.trim() : "";
  };
  const values: ContactMessage = {
    firstName: text("firstName"),
    lastName: text("lastName"),
    email: text("email"),
    phone: text("phone"),
    message: text("message"),
  };
  const errors: Partial<Record<ContactField, string>> = {};
  for (const field of Object.keys(LIMITS) as ContactField[]) {
    if (values[field].length > LIMITS[field]) errors[field] = `Keep this under ${LIMITS[field]} characters.`;
  }
  for (const field of REQUIRED) {
    if (!values[field]) errors[field] = "This is required.";
  }
  if (values.email && !errors.email && !EMAIL.test(values.email)) {
    errors.email = "Enter an email address, like name@example.com.";
  }
  return { values, errors };
}

/** Whether Cloudflare Turnstile says the form was sent by a person. */
export async function passedTurnstile(secret: string, token: string, ip: string | null): Promise<boolean> {
  if (!token) return false;
  const body = new FormData();
  body.set("secret", secret);
  body.set("response", token);
  if (ip) body.set("remoteip", ip);
  const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body,
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) return false;
  const { success } = (await response.json()) as { success?: boolean };
  return success === true;
}

/** Keeps a message, returning its id, so it survives an email that fails. */
export async function saveContact(db: D1Database, message: ContactMessage): Promise<number> {
  const row = await db
    .prepare(
      `INSERT INTO contact_messages (first_name, last_name, email, phone, message)
       VALUES (?, ?, ?, ?, ?) RETURNING id`,
    )
    .bind(message.firstName, message.lastName, message.email, message.phone || null, message.message)
    .first<{ id: number }>();
  return row!.id;
}

/** Records that a kept message's email went out. */
export async function markEmailed(db: D1Database, id: number): Promise<void> {
  await db.prepare(`UPDATE contact_messages SET emailed_at = datetime('now') WHERE id = ?`).bind(id).run();
}

const ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => ESCAPES[char]!);

// A header value can't carry a line break, which would end it and start another header.
// eslint-disable-next-line no-control-regex
const oneLine = (value: string) => value.replace(/[\u0000-\u001F\u007F-\u009F]+/g, " ").trim();

/** The email a message becomes: from the site, to the organization, replying to the sender. */
export function contactEmail(
  message: ContactMessage,
  { to, fromEmail, fromName }: { to: string; fromEmail: string; fromName: string },
) {
  const name = oneLine(`${message.firstName} ${message.lastName}`);
  const lines = [
    `From: ${name} <${message.email}>`,
    ...(message.phone ? [`Phone: ${oneLine(message.phone)}`] : []),
    "",
    message.message,
  ];
  return {
    from: `"${oneLine(fromName).replace(/[\\"]/g, (char) => `\\${char}`)}" <${oneLine(fromEmail)}>`,
    to,
    reply_to: oneLine(message.email),
    subject: `Contact form: ${name}`,
    text: `${lines.join("\n")}\n\nSent from the contact form. Reply to answer ${name}.`,
    html: `<p>${lines
      .slice(0, message.phone ? 2 : 1)
      .map(escapeHtml)
      .join("<br>")}</p>${message.message
      .split(/\n{2,}/)
      .map((paragraph) => `<p>${escapeHtml(paragraph).replace(/\n/g, "<br>")}</p>`)
      .join("")}<p>Sent from the contact form. Reply to answer ${escapeHtml(name)}.</p>`,
  };
}

/** Sends an email through Resend, as the chapter sites do. */
export async function sendEmail(apiKey: string, email: ReturnType<typeof contactEmail>): Promise<void> {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify(email),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(`Resend answered ${response.status}: ${await response.text()}`);
}

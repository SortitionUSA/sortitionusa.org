import { readFileSync } from "node:fs";
import { parse } from "jsonc-parser";
import { describe, expect, it } from "vitest";
import { EMAIL_VARS, emails } from "../../build-vars.mjs";
import { LIMITS, contactEmail, readContact } from "../../src/lib/contact";

const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
};

const filled = {
  firstName: " Ada ",
  lastName: "Lovelace",
  email: "ada@example.com",
  phone: "",
  message: "Hello\n\nHow do I start a chapter?",
};

describe("readContact", () => {
  it("trims a complete message and finds nothing wrong", () => {
    const { values, errors } = readContact(form(filled));
    expect(errors).toEqual({});
    expect(values.firstName).toBe("Ada");
    expect(values.phone).toBe("");
  });

  it("asks for each required field, and not the phone", () => {
    const { errors } = readContact(form({}));
    expect(Object.keys(errors).sort()).toEqual(["email", "firstName", "lastName", "message"]);
  });

  it("turns away an address with no @ or no domain", () => {
    expect(readContact(form({ ...filled, email: "ada" })).errors.email).toBeDefined();
    expect(readContact(form({ ...filled, email: "ada@example" })).errors.email).toBeDefined();
  });

  it("counts a line break once, as the form's maxlength does", () => {
    const { values, errors } = readContact(
      form({ ...filled, message: "a\r\n".repeat(LIMITS.message / 2 - 1) + "a" }),
    );
    expect(errors).toEqual({});
    expect(values.message).not.toContain("\r");
  });

  it("turns away a field over its limit", () => {
    const { errors } = readContact(form({ ...filled, message: "x".repeat(LIMITS.message + 1) }));
    expect(Object.keys(errors)).toEqual(["message"]);
  });
});

describe("contactEmail", () => {
  const to = { to: "office@example.org", fromEmail: "no-reply@example.org", fromName: 'Site "test"' };

  it("replies to the sender and names them in the subject", () => {
    const email = contactEmail(readContact(form(filled)).values, to);
    expect(email.reply_to).toBe("ada@example.com");
    expect(email.subject).toBe("Contact form: Ada Lovelace");
    expect(email.from).toBe('"Site \\"test\\"" <no-reply@example.org>');
    expect(email.text).toContain("How do I start a chapter?");
    expect(email.text).not.toContain("Phone:");
  });

  it("escapes what the sender typed and keeps line breaks out of the subject", () => {
    const values = { ...readContact(form(filled)).values, firstName: "A\r\nBcc: x", message: "<b>hi</b>" };
    const email = contactEmail(values, to);
    expect(email.subject).not.toMatch(/[\r\n]/);
    expect(email.html).toContain("&lt;b&gt;hi&lt;/b&gt;");
    expect(email.html).not.toContain("<b>");
  });
});

describe("each environment's addresses and keys", () => {
  const config = parse(readFileSync(new URL("../../wrangler.jsonc", import.meta.url), "utf8"));
  const environments: [string | undefined, Record<string, string>][] = [
    [undefined, config.vars],
    ...Object.entries(config.env as Record<string, { vars: Record<string, string> }>).map(
      ([name, { vars }]) => [name, vars] as [string, Record<string, string>],
    ),
  ];

  it.each(environments)("%s names every address the pages show", (name) => {
    expect(Object.keys(emails(name))).toEqual(EMAIL_VARS);
  });

  it.each(environments)("%s names where the contact form sends, and from whom", (_name, vars) => {
    for (const key of ["CONTACT_TO_EMAIL", "RESEND_FROM_EMAIL", "RESEND_FROM_NAME", "TURNSTILE_SITE_KEY"]) {
      expect(vars[key], key).toBeTruthy();
    }
  });

  it("sends messages to the organization only from production", () => {
    for (const [name, vars] of environments) {
      expect(vars.CONTACT_TO_EMAIL.endsWith("@sortitionusa.org"), name ?? "local").toBe(
        name === "production",
      );
    }
  });
});

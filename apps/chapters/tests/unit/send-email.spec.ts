import { afterEach, describe, expect, it, vi } from "vitest";
import { formatFromHeader, sendEmail, type EmailEnv } from "@sortitionusa/astro/email/send";

const BASE_ENV: EmailEnv = {
  RESEND_API_KEY: "re_test",
  RESEND_FROM_EMAIL: "no-reply@sortitionusa.dev",
  RESEND_FROM_NAME: "Sortition USA (staging)",
};

/** Captures the JSON body of the single request sendEmail() makes. */
function stubResend(response = new Response("{}", { status: 200 })) {
  const fetchMock = vi.fn(async () => response.clone());
  vi.stubGlobal("fetch", fetchMock);
  return () => {
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    return JSON.parse(String(init.body)) as Record<string, unknown>;
  };
}

const message = { to: "someone@example.com", subject: "Your login link", html: "<p>hi</p>", text: "hi" };

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("sendEmail", () => {
  it("sends both bodies, so the message isn't HTML-only", async () => {
    const body = stubResend();
    await sendEmail(BASE_ENV, message);

    // An HTML-only transactional mail is scored as spam on that alone. The
    // text part is not decoration: it is what a filter (and a text-only
    // client) reads.
    expect(body()).toMatchObject({ html: "<p>hi</p>", text: "hi" });
  });

  it("names the environment in the From header", async () => {
    const body = stubResend();
    await sendEmail(BASE_ENV, message);

    expect(body().from).toBe('"Sortition USA (staging)" <no-reply@sortitionusa.dev>');
  });

  it("omits reply_to entirely when no mailbox is configured", async () => {
    const body = stubResend();
    await sendEmail(BASE_ENV, message);

    // Sending `reply_to: undefined` would be dropped by JSON.stringify, but
    // sending "" would set a Reply-To header to nothing — worse than having
    // none. The key has to be absent.
    expect(body()).not.toHaveProperty("reply_to");
  });

  it("points replies at the configured mailbox when there is one", async () => {
    const body = stubResend();
    await sendEmail({ ...BASE_ENV, RESEND_REPLY_TO_EMAIL: "hello@sortitionusa.org" }, message);

    expect(body().reply_to).toBe("hello@sortitionusa.org");
  });

  it("points replies at the message's own replyTo over the environment's, without control characters", async () => {
    const body = stubResend();
    await sendEmail(
      { ...BASE_ENV, RESEND_REPLY_TO_EMAIL: "hello@sortitionusa.org" },
      { ...message, replyTo: "ada@example.com\r\nBcc: x@y.z", subject: "Hi\r\nBcc: x@y.z" },
    );

    expect(body()).toMatchObject({ reply_to: "ada@example.comBcc: x@y.z", subject: "HiBcc: x@y.z" });
  });

  it("throws on a non-2xx so a misconfigured sender surfaces", async () => {
    stubResend(new Response("domain not verified", { status: 403 }));

    // requestMagicLink() catches this and returns normally on purpose; the
    // throw is what puts the reason in the logs rather than losing the mail
    // silently.
    await expect(sendEmail(BASE_ENV, message)).rejects.toThrow(/403/);
  });
});

describe("formatFromHeader", () => {
  it("quotes the name so the environment survives the parse", () => {
    expect(formatFromHeader("Sortition USA (staging)", "no-reply@sortitionusa.dev")).toBe(
      '"Sortition USA (staging)" <no-reply@sortitionusa.dev>',
    );
  });

  it("escapes a quote and a backslash rather than ending the quoted string", () => {
    expect(formatFromHeader('A "B" \\ C', "x@y.z")).toBe('"A \\"B\\" \\\\ C" <x@y.z>');
  });

  it("drops CR and LF, which quoting does not neutralise", () => {
    // A newline in a display name ends the From header and starts whatever
    // follows it. Both values are static env vars today, so this is a guard
    // for the day the name becomes per-chapter, not a live hole.
    const header = formatFromHeader("Evil\r\nBcc: victim@example.com", "no-reply@sortitionusa.dev");

    expect(header).not.toMatch(/[\r\n]/);
    expect(header).toBe('"EvilBcc: victim@example.com" <no-reply@sortitionusa.dev>');
  });

  it("drops control characters from the address too", () => {
    expect(formatFromHeader("Name", "no-reply@sortitionusa.dev\r\nX: y")).toBe(
      '"Name" <no-reply@sortitionusa.devX: y>',
    );
  });
});

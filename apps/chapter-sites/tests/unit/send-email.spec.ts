import { afterEach, describe, expect, it, vi } from "vitest";
import { sendEmail, type EmailEnv } from "../../src/lib/auth/email";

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

  it("throws on a non-2xx so a misconfigured sender surfaces", async () => {
    stubResend(new Response("domain not verified", { status: 403 }));

    // requestMagicLink() catches this and returns normally on purpose; the
    // throw is what puts the reason in the logs rather than losing the mail
    // silently.
    await expect(sendEmail(BASE_ENV, message)).rejects.toThrow(/403/);
  });
});

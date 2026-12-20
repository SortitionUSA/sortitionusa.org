import { afterEach, describe, expect, it, vi } from "vitest";
import { formatFromHeader, sendEmail, sendEmails } from "@sortitionusa/astro/email/send";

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

const message = {
  from: { name: "Sortition USA (staging)", address: "no-reply@sortitionusa.dev" },
  to: "someone@example.com",
  subject: "Your login link",
  html: "<p>hi</p>",
  text: "hi",
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("sendEmail", () => {
  it("sends both bodies, so the message isn't HTML-only", async () => {
    const body = stubResend();
    await sendEmail("re_test", message);

    // An HTML-only transactional mail is scored as spam on that alone. The
    // text part is not decoration: it is what a filter (and a text-only
    // client) reads.
    expect(body()).toMatchObject({ html: "<p>hi</p>", text: "hi" });
  });

  it("names the environment in the From header", async () => {
    const body = stubResend();
    await sendEmail("re_test", message);

    expect(body().from).toBe('"Sortition USA (staging)" <no-reply@sortitionusa.dev>');
  });

  it("omits reply_to entirely when the message names none", async () => {
    const body = stubResend();
    await sendEmail("re_test", message);

    // Sending `reply_to: undefined` would be dropped by JSON.stringify, but
    // sending "" would set a Reply-To header to nothing — worse than having
    // none. The key has to be absent.
    expect(body()).not.toHaveProperty("reply_to");
  });

  it("points replies where the message says", async () => {
    const body = stubResend();
    await sendEmail("re_test", { ...message, replyTo: "hello@sortitionusa.org" });

    expect(body().reply_to).toBe("hello@sortitionusa.org");
  });

  it("drops control characters from the subject and Reply-To", async () => {
    const body = stubResend();
    await sendEmail("re_test", {
      ...message,
      replyTo: "ada@example.com\r\nBcc: x@y.z",
      subject: "Hi\r\nBcc: x@y.z",
    });

    expect(body()).toMatchObject({ reply_to: "ada@example.comBcc: x@y.z", subject: "HiBcc: x@y.z" });
  });

  it("throws on a non-2xx so a misconfigured sender surfaces", async () => {
    stubResend(new Response("domain not verified", { status: 403 }));

    // requestMagicLink() catches this and returns normally on purpose; the
    // throw is what puts the reason in the logs rather than losing the mail
    // silently.
    await expect(sendEmail("re_test", message)).rejects.toThrow(/403/);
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

describe("sendEmails", () => {
  it("asks Resend to send the rest when it refuses one, and logs that one", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) =>
      Response.json({ data: [{ id: "1" }], errors: [{ index: 1, message: "Invalid `to` field" }] }),
    );
    vi.stubGlobal("fetch", fetchMock);
    await sendEmails("re_test", [message, { ...message, to: "not-an-address" }]);

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://api.resend.com/emails/batch");
    expect(new Headers(init.headers).get("x-batch-validation")).toBe("permissive");
    expect(JSON.parse(String(init.body))).toHaveLength(2);
    expect(logged).toHaveBeenCalledWith("Resend refused an email", "Invalid `to` field");
    logged.mockRestore();
  });

  it("throws when none were sent", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("no", { status: 500 })),
    );
    await expect(sendEmails("re_test", [message])).rejects.toThrow("500");
  });
});

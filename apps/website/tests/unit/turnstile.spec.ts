import { afterEach, describe, expect, it, vi } from "vitest";
import { isPerson } from "../../src/lib/turnstile";

const sent = (token?: string) => {
  const form = new FormData();
  if (token !== undefined) form.set("cf-turnstile-response", token);
  return form;
};
const request = new Request("https://sortitionusa.org/contact", { method: "POST" });
const answers = (body: unknown) =>
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json(body)),
  );

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("isPerson", () => {
  it("refuses every form without the secret, rather than letting them all through", async () => {
    answers({ success: true });
    expect(await isPerson(undefined, sent("token"), request)).toBe(false);
  });

  it("refuses a form sent without a token", async () => {
    answers({ success: true });
    expect(await isPerson("secret", sent(), request)).toBe(false);
  });

  it("refuses a form when Turnstile can't be reached", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("offline");
      }),
    );
    expect(await isPerson("secret", sent("token"), request)).toBe(false);
  });

  it("goes by what Turnstile says", async () => {
    answers({ success: true });
    expect(await isPerson("secret", sent("token"), request)).toBe(true);
    answers({ success: false });
    expect(await isPerson("secret", sent("token"), request)).toBe(false);
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  EMPTY_PLEDGE,
  LIMITS,
  MAX_AMOUNT,
  MIN_AMOUNT,
  SOURCE,
  checkoutParams,
  parseDollars,
  pledgeFromLink,
  readPledge,
  sendPledge,
  type Pledge,
} from "../../src/lib/donation";

const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
};

const CHAPTERS = ["michigan", "ohio"];

const filled = {
  fund: "chapter",
  chapter: "michigan",
  listing: "named",
  display: " Ada ",
  tributeType: "In memory of",
  tributeName: "Grace",
  amount: "25",
  otherAmount: "",
  frequency: "once",
};

describe("parseDollars", () => {
  it("reads dollars as a donor might type them, in cents", () => {
    expect(parseDollars("50")).toBe(5000);
    expect(parseDollars(" $1,000 ")).toBe(100000);
    expect(parseDollars("12.5")).toBe(1250);
    expect(parseDollars("12.05")).toBe(1205);
  });

  it("refuses anything else", () => {
    for (const text of ["", "abc", "-5", "1.234", "1,00", "5e3", "$", "1.", "Infinity"]) {
      expect(parseDollars(text)).toBeNull();
    }
  });
});

describe("readPledge", () => {
  it("trims a complete pledge and finds nothing wrong", () => {
    const { values, cents, errors } = readPledge(form(filled), CHAPTERS);
    expect(errors).toEqual({});
    expect(values).toMatchObject({ fund: "chapter", chapter: "michigan", display: "Ada" });
    expect(cents).toBe(2500);
  });

  it("takes another amount within the limits", () => {
    const { cents, errors } = readPledge(
      form({ ...filled, amount: "other", otherAmount: "$1,234.50" }),
      CHAPTERS,
    );
    expect(errors).toEqual({});
    expect(cents).toBe(123450);
  });

  it("refuses another amount that's missing, unreadable or out of bounds", () => {
    for (const otherAmount of ["", "lots", String(MIN_AMOUNT - 1), String(MAX_AMOUNT + 1)]) {
      const { errors } = readPledge(form({ ...filled, amount: "other", otherAmount }), CHAPTERS);
      expect(Object.keys(errors), otherAmount).toEqual(["otherAmount"]);
    }
  });

  it("drops what the choices leave out", () => {
    const general = readPledge(form({ ...filled, fund: "general" }), CHAPTERS).values;
    expect(general.chapter).toBe("");
    const named = readPledge(form({ ...filled, otherAmount: "9" }), CHAPTERS).values;
    expect(named.tributeName).toBe("");
    expect(named.otherAmount).toBe("");
    const anonymous = readPledge(form({ ...filled, listing: "anonymous" }), CHAPTERS).values;
    expect(anonymous.display).toBe("");
  });

  it("asks for a chapter it lists and a tribute's name", () => {
    const { errors } = readPledge(
      form({ ...filled, chapter: "atlantis", listing: "tribute", tributeName: "" }),
      CHAPTERS,
    );
    expect(Object.keys(errors).sort()).toEqual(["chapter", "tributeName"]);
  });

  it("holds each text to its limit", () => {
    const long = "x".repeat(LIMITS.display + 1);
    expect(readPledge(form({ ...filled, display: long }), CHAPTERS).errors.display).toBeDefined();
  });

  it("reads a choice it doesn't offer as the first it does", () => {
    const { values, cents } = readPledge(
      form({ ...filled, fund: "x", amount: "1000000", frequency: "daily", tributeType: "<b>" }),
      CHAPTERS,
    );
    expect(values).toMatchObject({ fund: "general", frequency: "monthly", tributeType: "In honor of" });
    expect(cents).toBe(1000);
  });

  it("starts as the form does, with nothing wrong", () => {
    expect(readPledge(form({ ...EMPTY_PLEDGE }), CHAPTERS).errors).toEqual({});
  });
});

describe("checkoutParams", () => {
  const pledge: Pledge = { ...EMPTY_PLEDGE, frequency: "once" };

  it("asks for a one-time payment of the amount, marked as this site's", () => {
    const params = checkoutParams(pledge, 2500, "https://sortitionusa.org");
    expect(params).toMatchObject({
      mode: "payment",
      submit_type: "donate",
      "line_items[0][price_data][unit_amount]": "2500",
      "payment_intent_data[metadata][source]": SOURCE,
      success_url: "https://sortitionusa.org/donate?thanks",
    });
    expect(params["line_items[0][price_data][recurring][interval]"]).toBeUndefined();
  });

  it("asks for a monthly subscription marked the same way", () => {
    const params = checkoutParams({ ...pledge, frequency: "monthly" }, 2500, "https://x.test", "Michigan");
    expect(params).toMatchObject({
      mode: "subscription",
      "line_items[0][price_data][recurring][interval]": "month",
      "line_items[0][price_data][product_data][description]": "Michigan",
      "subscription_data[metadata][source]": SOURCE,
    });
    expect(params.submit_type).toBeUndefined();
  });

  // What the payment's metadata says of a sent form.
  const metadataOf = (fields: Record<string, string>) => {
    const { values, cents } = readPledge(form({ ...filled, ...fields }), CHAPTERS);
    const params = checkoutParams(values, cents, "https://x.test");
    return Object.fromEntries(
      Object.entries(params).flatMap(([key, value]) => {
        const name = /^payment_intent_data\[metadata\]\[(\w+)\]$/.exec(key)?.[1];
        return name ? [[name, value]] : [];
      }),
    );
  };

  it("tells Stripe what the gift is for and how it's listed, leaving out what the donor did", () => {
    expect(metadataOf({})).toEqual({
      source: SOURCE,
      fund: "chapter",
      chapter: "michigan",
      listing: "named",
      display_name: "Ada",
    });
    expect(metadataOf({ fund: "general", listing: "tribute" })).toEqual({
      source: SOURCE,
      fund: "general",
      listing: "tribute",
      tribute_type: "In memory of",
      tribute_name: "Grace",
    });
    expect(metadataOf({ fund: "general", listing: "anonymous" })).toEqual({
      source: SOURCE,
      fund: "general",
      listing: "anonymous",
    });
  });
});

describe("pledgeFromLink", () => {
  const chapters = [{ slug: "michigan", name: "Michigan" }];
  const link = (query: string) => pledgeFromLink(new URLSearchParams(query), chapters);

  it("starts as the form does, with no chapter chosen", () => {
    expect(link("")).toEqual(EMPTY_PLEDGE);
    expect(link("fund=chapter")).toMatchObject({ fund: "chapter", chapter: "" });
  });

  it("chooses a chapter by its name, and what it funds", () => {
    expect(link("chapter=Michigan")).toMatchObject({ fund: "chapter", chapter: "michigan" });
    expect(link("chapter=Atlantis")).toMatchObject({ fund: "general", chapter: "" });
  });

  it("chooses one of the amounts, or another within the limits, and how often", () => {
    expect(link("amount=25&frequency=once")).toMatchObject({
      amount: "25",
      otherAmount: "",
      frequency: "once",
    });
    expect(link("amount=5000")).toMatchObject({ amount: "other", otherAmount: "5000" });
  });

  it("leaves what a link can't choose as the form starts", () => {
    for (const amount of [String(MIN_AMOUNT - 1), String(MAX_AMOUNT + 1), "12.50", "lots"]) {
      expect(link(`amount=${amount}`), amount).toMatchObject({
        amount: EMPTY_PLEDGE.amount,
        otherAmount: "",
      });
    }
    expect(link("fund=x&frequency=daily")).toMatchObject({ fund: "general", frequency: "monthly" });
  });
});

describe("sendPledge", () => {
  const chapters = [{ slug: "michigan", name: "Michigan" }];
  const secrets = { STRIPE_SECRET_KEY: "sk_test_1", TURNSTILE_SECRET_KEY: "turnstile" };
  const post = (fields: Record<string, string>) =>
    new Request("https://sortitionusa.org/donate", {
      method: "POST",
      body: form({ ...filled, "cf-turnstile-response": "token", ...fields }),
    });
  // Answers Turnstile with `person`, and Stripe with a session or `stripe`'s status.
  const services = ({ person = true, stripe = 200 } = {}) => {
    const fetch = vi.fn(async (url: string | URL | Request, _init?: RequestInit) =>
      String(url).includes("turnstile")
        ? Response.json({ success: person })
        : stripe === 200
          ? Response.json({ id: "cs_1", url: "https://checkout.stripe.com/c/cs_1" })
          : new Response("no", { status: stripe }),
    );
    vi.stubGlobal("fetch", fetch);
    return fetch;
  };
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("sends the donor to pay on Stripe", async () => {
    const fetch = services();
    expect(await sendPledge(post({}), chapters, secrets)).toEqual({
      pay: "https://checkout.stripe.com/c/cs_1",
    });
    const body = new URLSearchParams(String(fetch.mock.calls[1]![1]!.body));
    expect(body.get("payment_intent_data[metadata][chapter]")).toBe("michigan");
    expect(body.get("success_url")).toBe("https://sortitionusa.org/donate?thanks");
    expect(body.get("line_items[0][price_data][product_data][description]")).toBe("Michigan");
  });

  it("gives the form back, without asking Stripe, when it's wrong or no person sent it", async () => {
    const fetch = services({ person: false });
    const wrong = await sendPledge(post({ chapter: "atlantis" }), chapters, secrets);
    expect(wrong).toMatchObject({
      problem: "Check the fields marked below.",
      errors: { chapter: "Choose a chapter." },
      // Not the one sent, which the form's list lacks: a browser would show its first chapter.
      values: { chapter: "" },
    });
    const robot = await sendPledge(post({}), chapters, secrets);
    expect(robot).toMatchObject({ problem: expect.stringContaining("person"), errors: {} });
    expect(fetch.mock.calls.some(([url]) => String(url).includes("stripe"))).toBe(false);
  });

  it("gives the form back where payments aren't set up", async () => {
    services();
    const sent = await sendPledge(post({}), chapters, { TURNSTILE_SECRET_KEY: "turnstile" });
    expect(sent).toMatchObject({ problem: "Payments aren't set up here." });
  });

  it("says the gift didn't go through when Stripe refuses it", async () => {
    services({ stripe: 400 });
    vi.spyOn(console, "error").mockImplementation(() => {});
    const sent = await sendPledge(post({}), chapters, secrets);
    expect(sent).toMatchObject({
      problem: expect.stringContaining("didn't go through"),
      values: { chapter: "michigan" },
    });
  });
});

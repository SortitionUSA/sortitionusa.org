import { describe, expect, it } from "vitest";
import {
  EMPTY_PLEDGE,
  LIMITS,
  MAX_AMOUNT,
  MIN_AMOUNT,
  SOURCE,
  checkoutParams,
  parseDollars,
  readPledge,
  recordStripeEvent,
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
    const params = checkoutParams(7, pledge, 2500, "https://sortitionusa.org");
    expect(params).toMatchObject({
      mode: "payment",
      submit_type: "donate",
      "line_items[0][price_data][unit_amount]": "2500",
      "metadata[pledge_id]": "7",
      "metadata[source]": SOURCE,
      "payment_intent_data[metadata][pledge_id]": "7",
      success_url: "https://sortitionusa.org/donate?thanks",
    });
    expect(params["line_items[0][price_data][recurring][interval]"]).toBeUndefined();
  });

  it("asks for a monthly subscription whose invoices carry the pledge", () => {
    const params = checkoutParams(7, { ...pledge, frequency: "monthly" }, 2500, "https://x.test", "Michigan");
    expect(params).toMatchObject({
      mode: "subscription",
      "line_items[0][price_data][recurring][interval]": "month",
      "line_items[0][price_data][product_data][description]": "Michigan",
      "subscription_data[metadata][pledge_id]": "7",
      "subscription_data[metadata][source]": SOURCE,
    });
    expect(params.submit_type).toBeUndefined();
  });
});

// A stand-in for D1 that records each statement run, alone or in a batch, and what was bound to it.
function database() {
  const statements: { sql: string; values: unknown[] }[] = [];
  const db = {
    prepare: (sql: string) => ({
      bind: (...values: unknown[]) => {
        const statement = { sql, values };
        return {
          statement,
          run: async () => {
            statements.push(statement);
            return {};
          },
        };
      },
    }),
    batch: async (batched: { statement: { sql: string; values: unknown[] } }[]) => {
      statements.push(...batched.map(({ statement }) => statement));
      return [];
    },
  } as unknown as D1Database;
  return { db, statements };
}

const metadata = { pledge_id: "7", source: SOURCE };
const session = {
  id: "cs_1",
  mode: "payment",
  payment_status: "paid",
  amount_total: 2500,
  payment_intent: "pi_1",
  subscription: null,
  customer_details: { email: "ada@example.com", name: "Ada Lovelace" },
  metadata,
};

describe("recordStripeEvent", () => {
  it("records who paid a one-time gift, and its payment", async () => {
    const { db, statements } = database();
    await recordStripeEvent(db, { type: "checkout.session.completed", data: { object: session } });
    expect(statements[0]!.values).toEqual(["cs_1", null, "ada@example.com", "Ada Lovelace", 7]);
    expect(statements[1]!.values).toEqual(["pi_1", 2500, 7]);
  });

  it("records a monthly gift's subscription, leaving its payments to its invoices", async () => {
    const { db, statements } = database();
    const monthly = { ...session, mode: "subscription", payment_intent: null, subscription: "sub_1" };
    await recordStripeEvent(db, { type: "checkout.session.completed", data: { object: monthly } });
    expect(statements).toHaveLength(1);
    expect(statements[0]!.values[1]).toBe("sub_1");
  });

  it("records each invoice's payment, in either API version's shape", async () => {
    const { db, statements } = database();
    const invoice = { id: "in_1", amount_paid: 2500 };
    await recordStripeEvent(db, {
      type: "invoice.paid",
      data: { object: { ...invoice, parent: { subscription_details: { metadata } } } },
    });
    await recordStripeEvent(db, {
      type: "invoice.paid",
      data: { object: { ...invoice, id: "in_2", subscription_details: { metadata } } },
    });
    expect(statements.map(({ values }) => values)).toEqual([
      ["in_1", 2500, 7],
      ["in_2", 2500, 7],
    ]);
  });

  it("ignores payments this site didn't start, and a session not yet paid", async () => {
    const { db, statements } = database();
    await recordStripeEvent(db, {
      type: "checkout.session.completed",
      data: { object: { ...session, metadata: { pledge_id: "7" } } },
    });
    await recordStripeEvent(db, { type: "invoice.paid", data: { object: { id: "in_1", amount_paid: 500 } } });
    expect(statements).toHaveLength(0);
    await recordStripeEvent(db, {
      type: "checkout.session.completed",
      data: { object: { ...session, payment_status: "unpaid" } },
    });
    expect(statements).toHaveLength(1);
  });
});

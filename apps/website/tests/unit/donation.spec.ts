import { describe, expect, it } from "vitest";
import { EMPTY_PLEDGE, LIMITS, SQUARESPACE_DONATION, readPledge } from "../../src/lib/donation";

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
  frequency: "once",
  email: "ada@example.com",
};

describe("readPledge", () => {
  it("trims a complete pledge and finds nothing wrong", () => {
    const { values, errors } = readPledge(form(filled), CHAPTERS);
    expect(errors).toEqual({});
    expect(values).toMatchObject({ fund: "chapter", chapter: "michigan", display: "Ada", amount: 25 });
  });

  it("drops what the choices leave out", () => {
    const general = readPledge(form({ ...filled, fund: "general" }), CHAPTERS).values;
    expect(general.chapter).toBe("");
    const named = readPledge(form(filled), CHAPTERS).values;
    expect(named.tributeName).toBe("");
    const anonymous = readPledge(form({ ...filled, listing: "anonymous" }), CHAPTERS).values;
    expect(anonymous.display).toBe("");
  });

  it("asks for a chapter it lists, a tribute's name and an email", () => {
    const { errors } = readPledge(
      form({ ...filled, chapter: "atlantis", listing: "tribute", tributeName: "", email: "" }),
      CHAPTERS,
    );
    expect(Object.keys(errors).sort()).toEqual(["chapter", "email", "tributeName"]);
  });

  it("turns away an address with no domain", () => {
    expect(readPledge(form({ ...filled, email: "ada@example" }), CHAPTERS).errors.email).toBeDefined();
  });

  it("holds each text to its limit", () => {
    const long = "x".repeat(LIMITS.display + 1);
    expect(readPledge(form({ ...filled, display: long }), CHAPTERS).errors.display).toBeDefined();
  });

  it("reads a choice it doesn't offer as the first it does", () => {
    const { values } = readPledge(
      form({ ...filled, fund: "x", amount: "1000000", frequency: "daily", tributeType: "<b>" }),
      CHAPTERS,
    );
    expect(values).toMatchObject({
      fund: "general",
      amount: 10,
      frequency: "monthly",
      tributeType: "In honor of",
    });
  });

  it("starts as the form does, valid but for the email", () => {
    const { errors } = readPledge(form({ ...EMPTY_PLEDGE, amount: String(EMPTY_PLEDGE.amount) }), CHAPTERS);
    expect(Object.keys(errors)).toEqual(["email"]);
  });
});

describe("SQUARESPACE_DONATION", () => {
  it("is a page on the Squarespace site", () => {
    expect(new URL(SQUARESPACE_DONATION).pathname).toBe("/give");
  });
});

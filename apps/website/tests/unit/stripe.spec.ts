import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyStripeSignature } from "../../src/lib/stripe";

const SECRET = "whsec_test";
const PAYLOAD = '{"type":"invoice.paid"}';
const NOW = 1_800_000_000;

const sign = (time: number, payload = PAYLOAD, secret = SECRET) =>
  createHmac("sha256", secret).update(`${time}.${payload}`).digest("hex");

describe("verifyStripeSignature", () => {
  it("accepts Stripe's signature of the body", async () => {
    expect(await verifyStripeSignature(PAYLOAD, `t=${NOW},v1=${sign(NOW)}`, SECRET, NOW)).toBe(true);
  });

  it("accepts any of several signatures, as while a secret is rolled", async () => {
    const header = `t=${NOW},v1=${sign(NOW, PAYLOAD, "old")},v1=${sign(NOW)},v0=abc`;
    expect(await verifyStripeSignature(PAYLOAD, header, SECRET, NOW)).toBe(true);
  });

  it("refuses a changed body, another secret, or no signature", async () => {
    const header = `t=${NOW},v1=${sign(NOW)}`;
    expect(await verifyStripeSignature(`${PAYLOAD} `, header, SECRET, NOW)).toBe(false);
    expect(await verifyStripeSignature(PAYLOAD, header, "whsec_other", NOW)).toBe(false);
    expect(await verifyStripeSignature(PAYLOAD, null, SECRET, NOW)).toBe(false);
    expect(await verifyStripeSignature(PAYLOAD, `t=${NOW}`, SECRET, NOW)).toBe(false);
    expect(await verifyStripeSignature(PAYLOAD, "garbage", SECRET, NOW)).toBe(false);
  });

  it("refuses a signature more than five minutes old", async () => {
    const old = NOW - 301;
    expect(await verifyStripeSignature(PAYLOAD, `t=${old},v1=${sign(old)}`, SECRET, NOW)).toBe(false);
  });
});

import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SOURCE } from "../../src/lib/donation";

// The Worker's environment, which the route reads from cloudflare:workers.
const env = vi.hoisted(() => ({}) as { STRIPE_WEBHOOK_SECRET?: string; DB?: D1Database });
vi.mock("cloudflare:workers", () => ({ env }));
const { POST } = await import("../../src/pages/donate/stripe-webhook");

const SECRET = "whsec_test";
const event = {
  type: "invoice.paid",
  created: 1_798_761_540,
  data: {
    object: {
      id: "in_1",
      amount_paid: 4200,
      parent: { subscription_details: { metadata: { pledge: "ref-7", source: SOURCE } } },
    },
  },
};

// A webhook as Stripe sends it, signed now with `secret`.
const webhook = (body = JSON.stringify(event), secret = SECRET) => {
  const time = Math.floor(Date.now() / 1000);
  const signature = createHmac("sha256", secret).update(`${time}.${body}`).digest("hex");
  return new Request("https://sortitionusa.org/donate/stripe-webhook", {
    method: "POST",
    headers: { "stripe-signature": `t=${time},v1=${signature}` },
    body,
  });
};
const answer = (request: Request) => POST({ request } as Parameters<typeof POST>[0]) as Promise<Response>;

// A stand-in for D1 that has pledge 7, and records what each statement run was bound to.
const database = () => {
  const ran: unknown[][] = [];
  const db = {
    prepare: () => ({
      bind: (...values: unknown[]) => ({
        first: async () => ({ id: 7 }),
        run: async () => void ran.push(values),
      }),
    }),
  } as unknown as D1Database;
  return { db, ran };
};

afterEach(() => {
  delete env.STRIPE_WEBHOOK_SECRET;
  delete env.DB;
});

describe("the Stripe webhook", () => {
  it("refuses everything where payments aren't set up", async () => {
    expect((await answer(webhook())).status).toBe(503);
  });

  it("refuses a webhook not signed with the endpoint's secret, recording nothing", async () => {
    const { db, ran } = database();
    Object.assign(env, { STRIPE_WEBHOOK_SECRET: SECRET, DB: db });
    expect((await answer(webhook(undefined, "whsec_other"))).status).toBe(400);
    expect(ran).toHaveLength(0);
  });

  it("records what a signed webhook says was paid", async () => {
    const { db, ran } = database();
    Object.assign(env, { STRIPE_WEBHOOK_SECRET: SECRET, DB: db });
    expect((await answer(webhook())).status).toBe(204);
    expect(ran).toEqual([[7, "in_1", 4200, 1_798_761_540]]);
  });

  it("answers, recording nothing, for a payment this site didn't start", async () => {
    const { db, ran } = database();
    Object.assign(env, { STRIPE_WEBHOOK_SECRET: SECRET, DB: db });
    const substack = { ...event, data: { object: { id: "in_2", amount_paid: 500 } } };
    expect((await answer(webhook(JSON.stringify(substack)))).status).toBe(204);
    expect(ran).toHaveLength(0);
  });
});

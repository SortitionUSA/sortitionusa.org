import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import { recordStripeEvent, type StripeEvent } from "../../lib/donation";
import { verifyStripeSignature } from "../../lib/stripe";

// Where Stripe tells the site what was paid (README.md, "The donation form"). Only a request
// signed with STRIPE_WEBHOOK_SECRET is read; an event this site didn't start is answered and
// ignored, as the account's other payments (Substack's) come here too.
export const prerender = false;

// The secret isn't in wrangler.jsonc's vars, so the generated types don't know it.
const secrets = env as { STRIPE_WEBHOOK_SECRET?: string };

export const POST: APIRoute = async ({ request }) => {
  const secret = secrets.STRIPE_WEBHOOK_SECRET;
  if (!secret) return new Response("Payments aren't set up here.", { status: 503 });
  const payload = await request.text();
  if (!(await verifyStripeSignature(payload, request.headers.get("stripe-signature"), secret))) {
    return new Response("The signature doesn't match.", { status: 400 });
  }
  // A failure answers 500, so Stripe sends the event again later.
  await recordStripeEvent(env.DB, JSON.parse(payload) as StripeEvent);
  return new Response(null, { status: 204 });
};

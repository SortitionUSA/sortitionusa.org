// The little of Stripe's API the donation form uses, with fetch and Web Crypto rather than
// Stripe's SDK: creating a Checkout Session, and checking that a webhook came from Stripe.
// Each environment's keys are secrets (README.md, "The donation form").

/** A Checkout Session, as far as this site reads it. */
export interface CheckoutSessionCreated {
  id: string;
  url: string;
}

/** Creates a Checkout Session from `params`, as Stripe's API takes them. */
export async function createCheckoutSession(
  secretKey: string,
  params: Record<string, string>,
): Promise<CheckoutSessionCreated> {
  const response = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams(params),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`Stripe answered ${response.status}: ${await response.text()}`);
  return (await response.json()) as CheckoutSessionCreated;
}

// How old a webhook's signature may be, in seconds, as Stripe's own libraries allow: a replayed
// request older than this is refused.
const TOLERANCE = 300;

// A signature's bytes, from the hex Stripe writes it in, or null if it isn't an HMAC-SHA256's 64
// hex digits.
const signatureBytes = (hex: string): Uint8Array<ArrayBuffer> | null =>
  /^[0-9a-f]{64}$/i.test(hex) ? Uint8Array.from(hex.match(/../g)!, (pair) => parseInt(pair, 16)) : null;

/**
 * Whether a webhook's body was signed by Stripe with the endpoint's secret, recently: its
 * Stripe-Signature header holds a time, `t`, and one or more `v1` signatures, each an
 * HMAC-SHA256 of `${t}.${payload}`. `now` is in seconds.
 */
export async function verifyStripeSignature(
  payload: string,
  header: string | null,
  secret: string,
  now = Date.now() / 1000,
): Promise<boolean> {
  if (!header) return false;
  const parts = header.split(",").map((part) => part.split("=", 2) as [string, string?]);
  const time = parts.find(([key]) => key === "t")?.[1];
  const signatures = parts.filter(([key]) => key === "v1").map(([, value]) => value ?? "");
  if (!time || !/^\d+$/.test(time) || signatures.length === 0) return false;
  if (Math.abs(now - Number(time)) > TOLERANCE) return false;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const data = encoder.encode(`${time}.${payload}`);
  // verify() compares in time that doesn't depend on where a signature differs.
  for (const signature of signatures) {
    const bytes = signatureBytes(signature);
    if (bytes && (await crypto.subtle.verify("HMAC", key, bytes, data))) return true;
  }
  return false;
}

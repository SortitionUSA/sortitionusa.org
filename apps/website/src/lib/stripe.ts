// The little of Stripe's API the donation form uses, creating a Checkout Session, with fetch
// rather than Stripe's SDK. Each environment's key is a secret (README.md, "The donation form").

/** Creates a Checkout Session from `params`, as Stripe's API takes them; `url` is its page to pay on. */
export async function createCheckoutSession(
  secretKey: string,
  params: Record<string, string>,
): Promise<{ url: string }> {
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
  return (await response.json()) as { url: string };
}

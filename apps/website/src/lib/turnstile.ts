// Cloudflare Turnstile's server-side check, for the forms a stranger can send: contact, invite,
// subscribe, join and donate.
// Locally and in previews the keys are Turnstile's published test keys, which always pass.

/** Where Turnstile's script and frame come from (src/components/Turnstile.astro). */
export const TURNSTILE_ORIGIN = "https://challenges.cloudflare.com";

/** What a form says when Turnstile doesn't pass it. */
export const NOT_A_PERSON = "We couldn't check that you're a person. Try sending it again.";

/**
 * Whether Turnstile says a sent form came from a person: never without the secret, which
 * refuses every form rather than letting them all through, nor if Turnstile can't be reached.
 */
export async function isPerson(
  secret: string | undefined,
  form: FormData,
  request: Request,
): Promise<boolean> {
  const token = form.get("cf-turnstile-response");
  if (!secret || typeof token !== "string") return false;
  return passedTurnstile(secret, token, request.headers.get("cf-connecting-ip")).catch(() => false);
}

/** Whether Cloudflare Turnstile says the form was sent by a person. */
export async function passedTurnstile(secret: string, token: string, ip: string | null): Promise<boolean> {
  if (!token) return false;
  const body = new FormData();
  body.set("secret", secret);
  body.set("response", token);
  if (ip) body.set("remoteip", ip);
  const response = await fetch(`${TURNSTILE_ORIGIN}/turnstile/v0/siteverify`, {
    method: "POST",
    body,
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) return false;
  const { success } = (await response.json()) as { success?: boolean };
  return success === true;
}

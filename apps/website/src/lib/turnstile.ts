// Cloudflare Turnstile's server-side check, for the forms a stranger can send: contact and invite.
// Locally and in previews the keys are Turnstile's published test keys, which always pass.

/** Whether Cloudflare Turnstile says the form was sent by a person. */
export async function passedTurnstile(secret: string, token: string, ip: string | null): Promise<boolean> {
  if (!token) return false;
  const body = new FormData();
  body.set("secret", secret);
  body.set("response", token);
  if (ip) body.set("remoteip", ip);
  const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body,
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) return false;
  const { success } = (await response.json()) as { success?: boolean };
  return success === true;
}

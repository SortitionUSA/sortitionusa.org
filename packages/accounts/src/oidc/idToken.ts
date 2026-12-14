import { toBase64Url } from "../auth/tokens";

/**
 * Signs an ID token with HS256, keyed by the client's own secret.
 *
 * HMAC rather than a key pair because there is one client and it already
 * holds a secret it shares with us: the wiki checks the signature with that
 * secret (OpenID Connect Core §10.1), so there is no signing key to keep, no
 * key set to publish, and nothing anyone but the wiki could verify the token
 * with — which suits a provider that speaks to the wiki alone.
 */
export async function signIdToken(
  claims: Record<string, unknown>,
  secret: string,
  typ: "JWT" | "logout+jwt" = "JWT",
): Promise<string> {
  const utf8 = new TextEncoder();
  const encode = (value: unknown) => toBase64Url(utf8.encode(JSON.stringify(value)));
  const signingInput = `${encode({ alg: "HS256", typ })}.${encode(claims)}`;
  const key = await crypto.subtle.importKey(
    "raw",
    utf8.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, utf8.encode(signingInput));
  return `${signingInput}.${toBase64Url(new Uint8Array(signature))}`;
}
